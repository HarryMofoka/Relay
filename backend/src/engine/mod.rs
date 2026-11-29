use std::collections::{BTreeMap, BTreeSet, VecDeque};

use serde::{Deserialize, Serialize};
use serde_json::json;
use thiserror::Error;

use crate::canonical::{domain_sha256_hex, DOMAIN_WORKFLOW_V1};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum WorkflowStatus {
    Draft,
    Validating,
    Ready,
    Active,
    Paused,
    Recovering,
    Completed,
    Failed,
    Cancelling,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum TaskStatus {
    Pending,
    Ready,
    Assigned,
    Accepted,
    Running,
    Submitted,
    Verifying,
    Verified,
    Completed,
    RetryableFailure,
    PermanentFailure,
    Expired,
    Disputed,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum SideEffectClass {
    None,
    IdempotentExternal,
    NonIdempotentExternal,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AuthoringMode {
    Manual,
    AiAssisted,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PrincipalKind {
    HumanUser,
    AiPlanner,
    SystemEngine,
}

#[derive(Debug, Error)]
pub enum EngineError {
    #[error("Workflow dependency graph contains a cycle involving: {0:?}")]
    CycleDetected(Vec<String>),
    #[error("AI planner holds draft-only authority and cannot activate workflows (DEC-002)")]
    AiActivationForbidden,
    #[error("AI-assisted workflow requires explicit human plan approval before activation (DEC-002)")]
    HumanPlanApprovalRequired,
    #[error("Invalid workflow state transition from {0:?} to {1:?}")]
    InvalidWorkflowTransition(WorkflowStatus, WorkflowStatus),
    #[error("Completed verified tasks are strictly immutable (INV-005)")]
    CompletedTaskImmutable,
    #[error("Rejected stale fencing token #{received} (expected #{expected}) (INV-003)")]
    StaleFencingToken { expected: i64, received: i64 },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskNode {
    pub task_key: String,
    pub capability_slug: String,
    pub side_effect_class: SideEffectClass,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DepEdge {
    pub upstream_task_key: String,
    pub downstream_task_key: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DagValidationResult {
    pub topological_order: Vec<String>,
    pub manifest_sha256: String,
}

/// Iterative Kahn's topological sort O(V + E) proving acyclicity (INV-001).
pub fn validate_acyclic_dag(
    tasks: &[TaskNode],
    deps: &[DepEdge],
) -> Result<DagValidationResult, EngineError> {
    let mut in_degree: BTreeMap<String, usize> = BTreeMap::new();
    let mut adj: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for t in tasks {
        in_degree.insert(t.task_key.clone(), 0);
        adj.insert(t.task_key.clone(), Vec::new());
    }

    let mut seen: BTreeSet<(String, String)> = BTreeSet::new();
    for e in deps {
        if e.upstream_task_key == e.downstream_task_key {
            return Err(EngineError::CycleDetected(vec![e.upstream_task_key.clone()]));
        }
        let pair = (e.upstream_task_key.clone(), e.downstream_task_key.clone());
        if seen.insert(pair) {
            if let (Some(list), Some(deg)) = (
                adj.get_mut(&e.upstream_task_key),
                in_degree.get_mut(&e.downstream_task_key),
            ) {
                list.push(e.downstream_task_key.clone());
                *deg += 1;
            }
        }
    }

    let mut queue: VecDeque<String> = in_degree
        .iter()
        .filter_map(|(k, &d)| if d == 0 { Some(k.clone()) } else { None })
        .collect();
    let mut order = Vec::with_capacity(tasks.len());

    while let Some(node) = queue.pop_front() {
        order.push(node.clone());
        if let Some(neighbors) = adj.get(&node) {
            for next in neighbors {
                if let Some(deg) = in_degree.get_mut(next) {
                    *deg -= 1;
                    if *deg == 0 {
                        queue.push_back(next.clone());
                    }
                }
            }
        }
    }

    if order.len() < tasks.len() {
        let cyclic: Vec<String> = in_degree
            .into_iter()
            .filter_map(|(k, d)| if d > 0 { Some(k) } else { None })
            .collect();
        return Err(EngineError::CycleDetected(cyclic));
    }

    let mut sorted_tasks: Vec<&TaskNode> = tasks.iter().collect();
    sorted_tasks.sort_by(|a, b| a.task_key.cmp(&b.task_key));
    let mut sorted_deps: Vec<&DepEdge> = deps.iter().collect();
    sorted_deps.sort_by(|a, b| {
        a.upstream_task_key
            .cmp(&b.upstream_task_key)
            .then_with(|| a.downstream_task_key.cmp(&b.downstream_task_key))
    });

    let canonical_payload = json!({
        "dependencies": sorted_deps.iter().map(|d| json!({
            "downstream_task_key": d.downstream_task_key,
            "upstream_task_key": d.upstream_task_key,
        })).collect::<Vec<_>>(),
        "tasks": sorted_tasks.iter().map(|t| json!({
            "capability_slug": t.capability_slug,
            "side_effect_class": t.side_effect_class,
            "task_key": t.task_key,
        })).collect::<Vec<_>>(),
    });
    let manifest_sha256 = domain_sha256_hex(DOMAIN_WORKFLOW_V1, &canonical_payload);

    Ok(DagValidationResult {
        topological_order: order,
        manifest_sha256,
    })
}

pub fn assert_workflow_transition(
    from: WorkflowStatus,
    to: WorkflowStatus,
    principal: PrincipalKind,
    authoring_mode: AuthoringMode,
    plan_approved_by_user_id: Option<uuid::Uuid>,
) -> Result<(), EngineError> {
    use WorkflowStatus::*;
    let allowed = matches!(
        (from, to),
        (Draft, Validating | Cancelled)
            | (Validating, Ready | Draft)
            | (Ready, Active | Draft | Cancelled)
            | (Active, Paused | Recovering | Completed | Failed | Cancelling)
            | (Paused, Active | Cancelling)
            | (Recovering, Active | Paused | Failed | Cancelling)
            | (Cancelling, Cancelled)
    );
    if !allowed {
        return Err(EngineError::InvalidWorkflowTransition(from, to));
    }
    if to == Active && principal == PrincipalKind::AiPlanner {
        return Err(EngineError::AiActivationForbidden);
    }
    if to == Active && authoring_mode == AuthoringMode::AiAssisted && plan_approved_by_user_id.is_none() {
        return Err(EngineError::HumanPlanApprovalRequired);
    }
    Ok(())
}

pub fn assert_fencing_token(expected: i64, received: i64, status: TaskStatus) -> Result<(), EngineError> {
    if status == TaskStatus::Completed {
        return Err(EngineError::CompletedTaskImmutable);
    }
    if expected != received {
        return Err(EngineError::StaleFencingToken { expected, received });
    }
    Ok(())
}

/// Enforces INV-009: never auto-retry NON_IDEMPOTENT_EXTERNAL tasks on ambiguous timeouts.
pub fn should_auto_retry_on_timeout(
    side_effect: SideEffectClass,
    attempt_count: i32,
    max_attempts: i32,
) -> bool {
    if side_effect == SideEffectClass::NonIdempotentExternal {
        return false;
    }
    attempt_count < max_attempts
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_cycle_in_dag() {
        let tasks = vec![
            TaskNode { task_key: "a".into(), capability_slug: "x".into(), side_effect_class: SideEffectClass::None },
            TaskNode { task_key: "b".into(), capability_slug: "x".into(), side_effect_class: SideEffectClass::None },
        ];
        let deps = vec![
            DepEdge { upstream_task_key: "a".into(), downstream_task_key: "b".into() },
            DepEdge { upstream_task_key: "b".into(), downstream_task_key: "a".into() },
        ];
        assert!(matches!(validate_acyclic_dag(&tasks, &deps), Err(EngineError::CycleDetected(_))));
    }

    #[test]
    fn enforces_dec_002_and_inv_009() {
        assert!(matches!(
            assert_workflow_transition(
                WorkflowStatus::Ready,
                WorkflowStatus::Active,
                PrincipalKind::AiPlanner,
                AuthoringMode::AiAssisted,
                Some(uuid::Uuid::new_v4())
            ),
            Err(EngineError::AiActivationForbidden)
        ));
        assert!(!should_auto_retry_on_timeout(SideEffectClass::NonIdempotentExternal, 1, 3));
        assert!(should_auto_retry_on_timeout(SideEffectClass::None, 1, 3));
    }
}
