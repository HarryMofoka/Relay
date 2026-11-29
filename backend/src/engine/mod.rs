use std::collections::{BTreeMap, BTreeSet, VecDeque};

use serde::{Deserialize, Serialize};
use serde_json::json;
use thiserror::Error;

use crate::canonical::{cmp_utf16, domain_sha256_hex, DOMAIN_WORKFLOW_V1};

#[allow(dead_code)]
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

impl WorkflowStatus {
    /// Strict DB string parser so unknown/unexpected statuses never silently coerce to Active.
    pub fn parse_db(raw: &str) -> Option<Self> {
        match raw {
            "DRAFT" => Some(Self::Draft),
            "VALIDATING" => Some(Self::Validating),
            "READY" => Some(Self::Ready),
            "ACTIVE" => Some(Self::Active),
            "PAUSED" => Some(Self::Paused),
            "RECOVERING" => Some(Self::Recovering),
            "COMPLETED" => Some(Self::Completed),
            "FAILED" => Some(Self::Failed),
            "CANCELLING" => Some(Self::Cancelling),
            "CANCELLED" => Some(Self::Cancelled),
            _ => None,
        }
    }
}

#[allow(dead_code)]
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

#[allow(dead_code)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PrincipalKind {
    HumanUser,
    AiPlanner,
    SystemEngine,
}

#[allow(dead_code)]
#[derive(Debug, Error)]
pub enum EngineError {
    #[error("Workflow must contain at least one task")]
    EmptyWorkflow,
    #[error("Duplicate task_key detected: {0}")]
    DuplicateTaskKey(String),
    #[error("Dependency references unknown task_key: {0}")]
    UnknownDependencyTask(String),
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
    #[error("Cancelled tasks cannot accept execution mutations (INV-004)")]
    CancelledTaskImmutable,
    #[error("Rejected stale fencing token #{received} (expected #{expected}) (INV-003)")]
    StaleFencingToken { expected: i64, received: i64 },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskNode {
    pub task_key: String,
    pub title: String,
    pub capability_slug: String,
    pub executor_type: String,
    pub side_effect_class: SideEffectClass,
    pub max_attempts: i32,
    pub lease_duration_sec: i32,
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

/// Iterative Kahn's topological sort O(V + E) proving acyclicity (INV-001) and computing
/// the exact `RELAY:WORKFLOW:V1` manifest hash matching `src/lib/canonical/hash.ts`.
pub fn validate_acyclic_dag(
    workflow_name: &str,
    workflow_objective: &str,
    tasks: &[TaskNode],
    deps: &[DepEdge],
) -> Result<DagValidationResult, EngineError> {
    if tasks.is_empty() {
        return Err(EngineError::EmptyWorkflow);
    }

    let mut in_degree: BTreeMap<String, usize> = BTreeMap::new();
    let mut adj: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for t in tasks {
        if in_degree.contains_key(&t.task_key) {
            return Err(EngineError::DuplicateTaskKey(t.task_key.clone()));
        }
        in_degree.insert(t.task_key.clone(), 0);
        adj.insert(t.task_key.clone(), Vec::new());
    }

    let mut seen: BTreeSet<(String, String)> = BTreeSet::new();
    for e in deps {
        if !in_degree.contains_key(&e.upstream_task_key) {
            return Err(EngineError::UnknownDependencyTask(e.upstream_task_key.clone()));
        }
        if !in_degree.contains_key(&e.downstream_task_key) {
            return Err(EngineError::UnknownDependencyTask(e.downstream_task_key.clone()));
        }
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
    sorted_tasks.sort_by(|a, b| cmp_utf16(&a.task_key, &b.task_key));
    let mut sorted_deps: Vec<(&str, &str)> = seen
        .iter()
        .map(|(up, down)| (up.as_str(), down.as_str()))
        .collect();
    sorted_deps.sort_by(|a, b| cmp_utf16(a.0, b.0).then_with(|| cmp_utf16(a.1, b.1)));

    // Exact 7-field task preimage + trimmed name/objective matching `hashWorkflowDefinition` in TS.
    let canonical_payload = json!({
        "dependencies": sorted_deps.iter().map(|(up, down)| json!({
            "downstream_task_key": down,
            "upstream_task_key": up,
        })).collect::<Vec<_>>(),
        "name": workflow_name.trim(),
        "objective": workflow_objective.trim(),
        "tasks": sorted_tasks.iter().map(|t| json!({
            "capability_slug": t.capability_slug,
            "executor_type": t.executor_type,
            "lease_duration_sec": t.lease_duration_sec,
            "max_attempts": t.max_attempts,
            "side_effect_class": t.side_effect_class,
            "task_key": t.task_key,
            "title": t.title.trim(),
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

#[allow(dead_code)]
pub fn assert_fencing_token(expected: i64, received: i64, status: TaskStatus) -> Result<(), EngineError> {
    if status == TaskStatus::Completed {
        return Err(EngineError::CompletedTaskImmutable);
    }
    if status == TaskStatus::Cancelled {
        return Err(EngineError::CancelledTaskImmutable);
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

    fn sample_task(key: &str, title: &str, cap: &str, exec: &str, se: SideEffectClass, max_att: i32) -> TaskNode {
        TaskNode {
            task_key: key.into(),
            title: title.into(),
            capability_slug: cap.into(),
            executor_type: exec.into(),
            side_effect_class: se,
            max_attempts: max_att,
            lease_duration_sec: 60,
        }
    }

    #[test]
    fn detects_cycle_in_dag() {
        let tasks = vec![
            sample_task("a", "Step A", "x", "APP_SERVICE", SideEffectClass::None, 3),
            sample_task("b", "Step B", "x", "APP_SERVICE", SideEffectClass::None, 3),
        ];
        let deps = vec![
            DepEdge { upstream_task_key: "a".into(), downstream_task_key: "b".into() },
            DepEdge { upstream_task_key: "b".into(), downstream_task_key: "a".into() },
        ];
        assert!(matches!(
            validate_acyclic_dag("Cycle Test", "Detect cycle", &tasks, &deps),
            Err(EngineError::CycleDetected(_))
        ));
    }

    #[test]
    fn rejects_empty_and_unknown_dependency_dags() {
        assert!(matches!(
            validate_acyclic_dag("Empty", "None", &[], &[]),
            Err(EngineError::EmptyWorkflow)
        ));
        let tasks = vec![sample_task("a", "Step A", "x", "APP_SERVICE", SideEffectClass::None, 3)];
        let bad_deps = vec![DepEdge {
            upstream_task_key: "a".into(),
            downstream_task_key: "missing".into(),
        }];
        assert!(matches!(
            validate_acyclic_dag("Broken", "Missing node", &tasks, &bad_deps),
            Err(EngineError::UnknownDependencyTask(_))
        ));
    }

    #[test]
    fn matches_typescript_canonical_workflow_hash_vector() {
        // Cross-language golden vector verified against `hashWorkflowDefinition` in `src/lib/canonical/hash.ts`.
        let tasks = vec![
            sample_task(
                "b_pay",
                "Pay",
                "billing.provision@2.1.0",
                "APP_SERVICE",
                SideEffectClass::NonIdempotentExternal,
                1,
            ),
            sample_task(
                "a_extract",
                "Extract",
                "docs.extract_entities@1.4.0",
                "AI_AGENT",
                SideEffectClass::None,
                3,
            ),
        ];
        let deps = vec![
            DepEdge {
                upstream_task_key: "a_extract".into(),
                downstream_task_key: "b_pay".into(),
            },
            // Duplicate edge must be deduplicated cleanly without changing manifest_sha256.
            DepEdge {
                upstream_task_key: "a_extract".into(),
                downstream_task_key: "b_pay".into(),
            },
        ];
        let result = validate_acyclic_dag("  Invoice Flow  ", "Verify and pay vendor", &tasks, &deps)
            .expect("valid DAG");
        assert_eq!(result.topological_order, vec!["a_extract", "b_pay"]);
        assert_eq!(
            result.manifest_sha256,
            "3245d0a42f5c88780d1c839930b53e947b5cb5f395b87608707e04374d84a52e"
        );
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
        assert!(matches!(
            assert_fencing_token(2, 2, TaskStatus::Cancelled),
            Err(EngineError::CancelledTaskImmutable)
        ));
    }
}
