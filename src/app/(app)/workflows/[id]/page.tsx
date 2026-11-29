"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Eye,
  GitBranch,
  History,
  ListTree,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { extractApiError } from "@/lib/api/client-error";
import { computeDownstreamImpact } from "@/lib/engine/state-machine";
import type { TaskStatus } from "@/lib/engine/types";

interface WorkflowRecord {
  workflow_id: string;
  workspace_id: string;
  name: string;
  objective: string;
  status: string;
  authoring_mode: string;
  created_at: string;
  updated_at: string;
  activated_at: string | null;
  completed_at: string | null;
}

interface TaskRecord {
  task_id: string;
  workflow_id: string;
  task_key: string;
  title: string;
  description: string;
  capability_slug: string;
  executor_type: string;
  side_effect_class: string;
  status: TaskStatus;
  attempt_count: number;
  max_attempts: number;
  last_error_code: string | null;
  last_error_message: string | null;
  last_output: Record<string, unknown> | null;
  updated_at: string;
}

interface DependencyRecord {
  dependency_id: string;
  upstream_task_id: string;
  downstream_task_id: string;
}

interface AttemptRecord {
  attempt_id: string;
  task_id: string;
  attempt_number: number;
  status: string;
  started_at: string;
  finished_at: string | null;
}

interface VerificationRecord {
  verification_id: string;
  task_id: string;
  gate_name: string;
  verifier_type: string;
  outcome: string;
  diagnostics: unknown;
  verified_at: string;
}

interface ApprovalRecord {
  approval_id: string;
  task_id: string;
  status: string;
  decision_rationale: string | null;
  decided_at: string | null;
}

interface EventRecord {
  event_id: string;
  task_id: string | null;
  event_type: string;
  actor_type: string;
  payload: Record<string, unknown> | null;
  occurred_at: string;
}

interface RecoveryRecord {
  recovery_id: string;
  task_id: string;
  strategy: string;
  reason: string;
  status: string;
  created_at: string;
}

interface OnchainWorkflowMeta {
  onchain_pda: string;
  owner_pubkey: string;
  definition_version: number;
  definition_hash: string;
  onchain_status: string;
  sync_status: string;
  last_tx_signature: string | null;
}

interface AttestationMeta {
  attestation_id: string;
  task_id: string;
  attempt_number: number;
  attestation_pda: string;
  outcome: string;
  commitment_status: string;
  recorded_at: string;
}

interface FailureDiagnosisView {
  providerUsed: string;
  advisoryOnly: boolean;
  rootCauseSummary: string;
  safeToAutoRetry: boolean;
  requiresExternalReconciliation: boolean;
  recommendedStrategy: "RETRY_SAME" | "REASSIGN_EXECUTOR" | "MANUAL_OVERRIDE" | "OPERATOR_ABORT";
  recommendedBackupExecutor: { executorId: string; name: string } | null;
  preservedCompletedCount: number;
  requiredHumanChecks: string[];
}

interface WorkflowDetailPayload {
  workflow: WorkflowRecord;
  tasks: TaskRecord[];
  dependencies: DependencyRecord[];
  attempts: AttemptRecord[];
  verifications: VerificationRecord[];
  approvals: ApprovalRecord[];
  events: EventRecord[];
  recoveries: RecoveryRecord[];
  onchain?: OnchainWorkflowMeta | null;
  attestations?: AttestationMeta[];
}

function buildTopologicalStages(tasks: TaskRecord[], dependencies: DependencyRecord[]): TaskRecord[][] {
  if (tasks.length === 0) return [];
  const taskMap = new Map(tasks.map((t) => [t.task_id, t]));
  const adj = new Map<string, string[]>();
  const inDeg = new Map<string, number>();

  for (const t of tasks) {
    adj.set(t.task_id, []);
    inDeg.set(t.task_id, 0);
  }
  for (const d of dependencies) {
    if (!taskMap.has(d.upstream_task_id) || !taskMap.has(d.downstream_task_id)) continue;
    adj.get(d.upstream_task_id)?.push(d.downstream_task_id);
    inDeg.set(d.downstream_task_id, (inDeg.get(d.downstream_task_id) ?? 0) + 1);
  }

  const stages: TaskRecord[][] = [];
  let frontier = Array.from(inDeg.entries())
    .filter(([, deg]) => deg === 0)
    .map(([id]) => id);
  const placed = new Set<string>();

  while (frontier.length > 0) {
    const stageTasks = frontier
      .map((id) => taskMap.get(id))
      .filter((t): t is TaskRecord => Boolean(t));
    if (stageTasks.length > 0) stages.push(stageTasks);

    const nextFrontier: string[] = [];
    for (const id of frontier) {
      placed.add(id);
      for (const down of adj.get(id) ?? []) {
        const next = (inDeg.get(down) ?? 1) - 1;
        inDeg.set(down, next);
        if (next === 0) nextFrontier.push(down);
      }
    }
    frontier = nextFrontier;
  }

  const leftovers = tasks.filter((t) => !placed.has(t.task_id));
  if (leftovers.length > 0) stages.push(leftovers);
  return stages;
}

function statusMeta(status: string): {
  label: string;
  classes: string;
  Icon: typeof CheckCircle2;
} {
  switch (status) {
    case "COMPLETED":
    case "VERIFIED":
      return {
        label: "Completed",
        classes: "border-emerald-400/35 bg-emerald-400/12 text-emerald-200",
        Icon: CheckCircle2,
      };
    case "ACTIVE":
    case "RUNNING":
    case "READY":
    case "ASSIGNED":
    case "ACCEPTED":
      return {
        label: status === "ACTIVE" ? "Running" : "In Progress",
        classes: "border-white/30 bg-white/12 text-white",
        Icon: Play,
      };
    case "VERIFYING":
    case "SUBMITTED":
      return {
        label: "Awaiting Review",
        classes: "border-amber-300/35 bg-amber-400/12 text-amber-200",
        Icon: Clock,
      };
    case "RECOVERING":
    case "RETRYABLE_FAILURE":
    case "EXPIRED":
      return {
        label: "Needs Recovery",
        classes: "border-amber-300/45 bg-amber-500/15 text-amber-100",
        Icon: AlertTriangle,
      };
    case "PERMANENT_FAILURE":
    case "FAILED":
    case "DISPUTED":
      return {
        label: "Halted",
        classes: "border-red-400/40 bg-red-500/15 text-red-200",
        Icon: AlertOctagon,
      };
    case "PAUSED":
      return {
        label: "Paused",
        classes: "border-white/25 bg-white/[0.06] text-white/80",
        Icon: Pause,
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        classes: "border-white/15 bg-white/[0.03] text-white/45",
        Icon: XCircle,
      };
    default:
      return {
        label: status === "DRAFT" ? "Draft" : "Waiting",
        classes: "border-white/15 bg-white/[0.04] text-white/60",
        Icon: Clock,
      };
  }
}

function actorMeta(actorType: string) {
  if (actorType === "AI_AGENT") return { label: "AI Agent", Icon: Bot };
  if (actorType === "HUMAN") return { label: "Human Reviewer", Icon: UserCheck };
  return { label: "Connected App", Icon: Cpu };
}

function safetyBadgeLabel(safety: string): string {
  if (safety === "NON_IDEMPOTENT_EXTERNAL") return "One-Time Action";
  if (safety === "IDEMPOTENT_EXTERNAL") return "Safe Retry";
  return "Read-Only";
}

function formatEventType(eventType: string): string {
  switch (eventType) {
    case "workflow.draft_created":
      return "Workflow draft created";
    case "task.completed":
      return "Step verified and completed";
    case "approval.requested":
      return "Paused for human approval";
    case "approval.approved":
      return "Approval accepted";
    case "approval.rejected":
      return "Approval rejected";
    case "task.failed":
      return "Step halted — recovery triggered";
    case "recovery.succeeded":
      return "Step recovered by operator";
    default:
      return eventType.replace(/\./g, " ");
  }
}

export default function WorkflowDetailPage() {
  const params = useParams<{ id: string }>();
  const workflowId = params.id;
  const { activeWorkspace, refreshBadges } = useWorkspace();
  const { isOnline } = usePwa();

  const [detail, setDetail] = useState<WorkflowDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"auto" | "graph" | "list">("auto");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<"overview" | "outputs" | "checks" | "recovery">(
    "overview"
  );
  const [highlightImpact, setHighlightImpact] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Recovery form state
  const [recoveryStrategy, setRecoveryStrategy] = useState<
    "RETRY_SAME" | "REASSIGN_EXECUTOR" | "MANUAL_OVERRIDE" | "OPERATOR_ABORT"
  >("RETRY_SAME");
  const [ackSideEffect, setAckSideEffect] = useState(false);
  const [recoveryReason, setRecoveryReason] = useState("");
  const [diagnosis, setDiagnosis] = useState<FailureDiagnosisView | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);
  const [liveStreamConnected, setLiveStreamConnected] = useState(false);

  const loadWorkflow = useCallback(async () => {
    if (!activeWorkspace || !workflowId) {
      setLoading(false);
      return;
    }
    if (!navigator.onLine) {
      setErrorMsg("Offline — Connect to inspect full workflow details and controls.");
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/${workflowId}`
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not load workflow.").message);
        setLoading(false);
        return;
      }
      setDetail(data as WorkflowDetailPayload);
      setErrorMsg("");
      setSelectedTaskId((prev) => {
        const tasks = (data as WorkflowDetailPayload).tasks;
        if (prev && tasks.some((t) => t.task_id === prev)) return prev;
        const prioritized =
          tasks.find((t) =>
            ["PERMANENT_FAILURE", "RETRYABLE_FAILURE", "EXPIRED", "VERIFYING"].includes(t.status)
          ) ?? tasks[0];
        return prioritized?.task_id ?? null;
      });
    } catch {
      setErrorMsg("Network interrupted while loading workflow.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, workflowId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadWorkflow();
    }, 0);
    return () => clearTimeout(t);
  }, [loadWorkflow, isOnline]);

  // Live SSE Event Stream Subscription (debounced auto-refresh prevents rapid event storms)
  useEffect(() => {
    if (!activeWorkspace || !workflowId || !isOnline || typeof EventSource === "undefined") {
      return;
    }
    const es = new EventSource(
      `/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/${workflowId}/events/stream`
    );
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    es.addEventListener("connected", () => {
      setLiveStreamConnected(true);
    });
    es.addEventListener("workflow_event", () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void loadWorkflow();
        void refreshBadges();
      }, 400);
    });
    es.onerror = () => {
      setLiveStreamConnected(false);
    };
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      es.close();
      setLiveStreamConnected(false);
    };
  }, [activeWorkspace, workflowId, isOnline, loadWorkflow, refreshBadges]);

  const stages = useMemo(
    () => (detail ? buildTopologicalStages(detail.tasks, detail.dependencies) : []),
    [detail]
  );

  const failedTask = useMemo(
    () =>
      detail?.tasks.find((t) =>
        ["PERMANENT_FAILURE", "RETRYABLE_FAILURE", "EXPIRED", "DISPUTED"].includes(t.status)
      ) ?? null,
    [detail]
  );

  const impact = useMemo(() => {
    if (!detail || !failedTask) return null;
    const idToKey = new Map(detail.tasks.map((t) => [t.task_id, t.task_key]));
    return computeDownstreamImpact({
      failedTaskKey: failedTask.task_key,
      tasks: detail.tasks.map((t) => ({ taskKey: t.task_key, status: t.status })),
      dependencies: detail.dependencies
        .map((d) => ({
          upstreamTaskKey: idToKey.get(d.upstream_task_id) ?? "",
          downstreamTaskKey: idToKey.get(d.downstream_task_id) ?? "",
        }))
        .filter((d) => d.upstreamTaskKey && d.downstreamTaskKey),
    });
  }, [detail, failedTask]);

  const selectedTask = useMemo(
    () => detail?.tasks.find((t) => t.task_id === selectedTaskId) ?? null,
    [detail, selectedTaskId]
  );

  const handleDiagnoseFailure = async () => {
    if (!activeWorkspace || !selectedTask || !isOnline) return;
    setDiagnosing(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/tasks/${selectedTask.task_id}/diagnose`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not analyze step failure.").message);
      } else {
        setDiagnosis(data.diagnosis as FailureDiagnosisView);
      }
    } catch {
      setErrorMsg("Network interrupted while running failure diagnosis.");
    } finally {
      setDiagnosing(false);
    }
  };

  const selectedAttempts = useMemo(
    () => (detail?.attempts ?? []).filter((a) => a.task_id === selectedTaskId),
    [detail, selectedTaskId]
  );
  const selectedVerifications = useMemo(
    () => (detail?.verifications ?? []).filter((v) => v.task_id === selectedTaskId),
    [detail, selectedTaskId]
  );
  const selectedRecoveries = useMemo(
    () => (detail?.recoveries ?? []).filter((r) => r.task_id === selectedTaskId),
    [detail, selectedTaskId]
  );
  const selectedPendingApproval = useMemo(
    () =>
      (detail?.approvals ?? []).find(
        (a) => a.task_id === selectedTaskId && a.status === "PENDING"
      ) ?? null,
    [detail, selectedTaskId]
  );

  const handleSelectTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setAckSideEffect(false);
    setRecoveryReason("");
    setDiagnosis(null);
    setMobileDrawerOpen(true);
  };

  const handleActivate = async () => {
    if (!activeWorkspace || !detail || !isOnline) return;
    setBusyAction("activate");
    setErrorMsg("");
    setActionMsg("");
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/${detail.workflow.workflow_id}/activate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ humanPlanApprovalAcknowledged: true }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not launch workflow.").message);
      } else {
        setActionMsg(
          data.paused_at_approval
            ? "Workflow launched — paused cleanly at the human review checkpoint."
            : data.status === "RECOVERING" || data.status === "FAILED"
            ? `Workflow launched and halted in ${data.status} state. Inspect the halted step below.`
            : "Workflow launched and all automated steps completed cleanly."
        );
        await Promise.all([loadWorkflow(), refreshBadges()]);
      }
    } catch {
      setErrorMsg("Network interrupted while launching workflow.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleWorkflowControl = async (
    action: "pause" | "resume" | "cancel" | "inject_failure",
    extra?: { taskId?: string; failureMode?: "TRANSIENT_INFRA" | "AMBIGUOUS_TIMEOUT" }
  ) => {
    if (!activeWorkspace || !detail || !isOnline) return;
    setBusyAction(action);
    setErrorMsg("");
    setActionMsg("");
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/${detail.workflow.workflow_id}/control`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...extra }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not run control action.").message);
      } else {
        setConfirmCancel(false);
        if (action === "inject_failure") {
          setHighlightImpact(true);
          setInspectorTab("recovery");
          setActionMsg(
            "Failure simulated safely. Completed upstream work remains preserved; choose a recovery strategy below."
          );
        } else {
          setActionMsg(`Workflow updated to ${data.status}.`);
        }
        await Promise.all([loadWorkflow(), refreshBadges()]);
      }
    } catch {
      setErrorMsg("Network interrupted while updating workflow.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecoverTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !selectedTask || !isOnline) return;
    if (recoveryReason.trim().length < 3) {
      setErrorMsg("Enter a brief reason (at least 3 characters) for the recovery log.");
      return;
    }

    setBusyAction("recover");
    setErrorMsg("");
    setActionMsg("");
    try {
      const res = await fetch(
        `/api/v1/workspaces/${activeWorkspace.workspace_id}/tasks/${selectedTask.task_id}/recover`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            strategy: recoveryStrategy,
            acknowledgeSideEffectRisk: ackSideEffect,
            reason: recoveryReason.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Recovery action blocked.").message);
      } else {
        setRecoveryReason("");
        setAckSideEffect(false);
        setHighlightImpact(false);
        setActionMsg(
          data.outcome === "ABORTED"
            ? "Step aborted and remaining workflow halted. Previously completed steps stay preserved."
            : data.outcome === "FAILED"
            ? "Retry ran but the step failed again — inspect updated diagnostics below."
            : "Step recovered cleanly without re-running completed upstream work."
        );
        await Promise.all([loadWorkflow(), refreshBadges()]);
      }
    } catch {
      setErrorMsg("Network interrupted while submitting recovery.");
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-[70vh] flex items-center justify-center gap-3 text-xs text-white/55">
        <Loader2 size={16} className="animate-spin" /> Loading workflow console...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="w-full min-h-[70vh] flex flex-col items-center justify-center px-6 text-center space-y-4">
        <AlertTriangle size={24} className="text-amber-200" />
        <h1 className="text-lg font-medium text-white" style={{ fontFamily: "'Inter', sans-serif" }}>
          {errorMsg || "Workflow unavailable"}
        </h1>
        <Link
          href="/dashboard"
          className="liquid-glass rounded-full px-5 py-2.5 text-xs text-white inline-flex items-center gap-2"
        >
          <ArrowLeft size={14} /> Back to Dashboard
        </Link>
      </div>
    );
  }

  const wf = detail.workflow;
  const wfBadge = statusMeta(wf.status);
  const WfIcon = wfBadge.Icon;
  const completedCount = detail.tasks.filter((t) => t.status === "COMPLETED").length;
  const totalCount = detail.tasks.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const isRecoverableStatus =
    selectedTask !== null &&
    ["PERMANENT_FAILURE", "RETRYABLE_FAILURE", "EXPIRED", "DISPUTED"].includes(selectedTask.status);

  const showGraphClass =
    viewMode === "graph" ? "block" : viewMode === "list" ? "hidden" : "hidden lg:block";
  const showListClass =
    viewMode === "list" ? "block" : viewMode === "graph" ? "hidden" : "block lg:hidden";

  const renderInspectorBody = () => {
    if (!selectedTask) {
      return (
        <div className="p-8 text-xs text-white/50">
          Select any step in the workflow to inspect outputs, quality checks, and recovery controls.
        </div>
      );
    }

    const tMeta = statusMeta(selectedTask.status);
    const TIcon = tMeta.Icon;
    const aMeta = actorMeta(selectedTask.executor_type);
    const AIcon = aMeta.Icon;
    const needsOneTimeAck =
      selectedTask.side_effect_class === "NON_IDEMPOTENT_EXTERNAL" &&
      recoveryStrategy !== "OPERATOR_ABORT";

    return (
      <div className="flex flex-col h-full">
        {/* Inspector Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full border ${tMeta.classes}`}
              >
                <TIcon size={12} /> {tMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-0.5 rounded-full border border-white/[0.12] bg-white/[0.03] text-white/70">
                <AIcon size={12} /> {aMeta.label}
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  selectedTask.side_effect_class === "NON_IDEMPOTENT_EXTERNAL"
                    ? "border-amber-300/35 bg-amber-400/10 text-amber-200"
                    : "border-white/[0.1] bg-white/[0.03] text-white/60"
                }`}
              >
                {safetyBadgeLabel(selectedTask.side_effect_class)}
              </span>
            </div>
            <h2
              className="text-base font-medium text-white"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {selectedTask.title}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close inspector"
            onClick={() => setMobileDrawerOpen(false)}
            className="xl:hidden min-w-[40px] min-h-[40px] rounded-full liquid-glass inline-flex items-center justify-center text-white/80 cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Inspector Tabs */}
        <div className="px-4 border-b border-white/[0.08] grid grid-cols-4 gap-1">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "outputs", label: "Outputs" },
              { id: "checks", label: `Checks (${selectedVerifications.length})` },
              { id: "recovery", label: "Recovery" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`min-h-[42px] text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                inspectorTab === tab.id
                  ? "border-white text-white"
                  : "border-transparent text-white/50 hover:text-white/80"
              }`}
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Inspector Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {inspectorTab === "overview" && (
            <>
              <p className="text-xs text-white/70 leading-relaxed">
                {selectedTask.description || "Structured workflow step."}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                    Attempts Used
                  </div>
                  <div className="text-sm font-medium text-white mt-1">
                    Attempt #{selectedTask.attempt_count} of {selectedTask.max_attempts}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                    Capability
                  </div>
                  <div className="text-xs font-mono text-white/85 mt-1 truncate">
                    {selectedTask.capability_slug}
                  </div>
                </div>
              </div>

              {selectedTask.status === "COMPLETED" && (
                <div className="p-4 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] flex items-start gap-3 text-xs text-emerald-100">
                  <ShieldCheck size={16} className="shrink-0 mt-0.5 text-emerald-300" />
                  <span>
                    <strong className="font-medium text-white">Verified &amp; Preserved:</strong>{" "}
                    This step is locked. Downstream failures or recoveries will never erase or
                    re-run this completed work.
                  </span>
                </div>
              )}

              {selectedPendingApproval && (
                <div className="p-4 rounded-xl border border-amber-300/30 bg-amber-400/[0.07] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-100">
                    <UserCheck size={15} /> Waiting for human sign-off
                  </div>
                  <p className="text-xs text-white/70">
                    Review outputs and submit your decision in the Approval Workspace to keep this
                    workflow moving.
                  </p>
                  <Link
                    href="/approvals"
                    className="bg-white text-black rounded-full min-h-[40px] px-5 text-xs font-medium inline-flex items-center gap-2"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Open Approval Workspace <ArrowRight size={13} />
                  </Link>
                </div>
              )}

              {selectedTask.last_error_message && (
                <div className="p-4 rounded-xl border border-red-400/30 bg-red-500/[0.08] space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-red-200">
                    Diagnostic · {selectedTask.last_error_code ?? "STEP_HALTED"}
                  </div>
                  <p className="text-xs text-red-100/90 leading-relaxed">
                    {selectedTask.last_error_message}
                  </p>
                  <button
                    type="button"
                    onClick={() => setInspectorTab("recovery")}
                    className="mt-1 bg-white text-black rounded-full min-h-[38px] px-4 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} /> Open Recovery Controls
                  </button>
                </div>
              )}

              {/* Live Fault-Tolerance Sandbox Drill on non-completed tasks */}
              {selectedTask.status !== "COMPLETED" && selectedTask.status !== "CANCELLED" && (
                <div className="pt-3 border-t border-white/[0.08] space-y-3">
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45 flex items-center gap-1.5">
                    <Zap size={12} /> Resilience Drill (Test Live Recovery)
                  </div>
                  <p className="text-xs text-white/55">
                    Simulate an outage on this step to watch RELAY preserve completed upstream steps
                    and guard one-time actions against duplicate retries.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null || !isOnline}
                      onClick={() =>
                        void handleWorkflowControl("inject_failure", {
                          taskId: selectedTask.task_id,
                          failureMode: "TRANSIENT_INFRA",
                        })
                      }
                      className="liquid-glass rounded-xl min-h-[42px] px-3.5 text-xs text-white/85 hover:text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <AlertTriangle size={13} /> Simulate Worker Stall
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null || !isOnline}
                      onClick={() =>
                        void handleWorkflowControl("inject_failure", {
                          taskId: selectedTask.task_id,
                          failureMode: "AMBIGUOUS_TIMEOUT",
                        })
                      }
                      className="liquid-glass rounded-xl min-h-[42px] px-3.5 text-xs text-amber-200 hover:text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <ShieldAlert size={13} /> Simulate API Timeout
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {inspectorTab === "outputs" && (
            <div className="space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                Structured Step Output
              </div>
              {selectedTask.last_output ? (
                <pre className="p-4 rounded-xl border border-white/[0.1] bg-black/75 text-xs font-mono text-white/85 overflow-x-auto whitespace-pre-wrap break-words leading-relaxed">
                  {JSON.stringify(selectedTask.last_output, null, 2)}
                </pre>
              ) : (
                <div className="p-6 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/50">
                  No structured output recorded yet for this step.
                </div>
              )}
            </div>
          )}

          {inspectorTab === "checks" && (
            <div className="space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                Independent Verification Gates
              </div>
              {selectedVerifications.length === 0 ? (
                <div className="p-6 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/50">
                  Verification checks run independently once this step submits an output.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedVerifications.map((v) => {
                    const passed = v.outcome === "PASSED";
                    const diagList = Array.isArray(v.diagnostics) ? v.diagnostics : [];
                    return (
                      <div
                        key={v.verification_id}
                        className="p-4 rounded-xl border border-white/[0.09] bg-white/[0.02] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-white">{v.gate_name}</span>
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                              passed
                                ? "border-emerald-400/35 bg-emerald-400/12 text-emerald-200"
                                : "border-red-400/35 bg-red-500/12 text-red-200"
                            }`}
                          >
                            {passed ? "Passed" : "Failed"}
                          </span>
                        </div>
                        {diagList.length > 0 && (
                          <ul className="text-xs text-white/60 space-y-1">
                            {diagList.map((d, idx) => (
                              <li key={idx}>• {String(d)}</li>
                            ))}
                          </ul>
                        )}
                        <div className="text-[10px] font-mono text-white/35">
                          {new Date(v.verified_at).toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {inspectorTab === "recovery" && (
            <div className="space-y-5">
              {selectedTask.status === "COMPLETED" ? (
                <div className="p-4 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] text-xs text-emerald-100">
                  This step is already completed and preserved. Recovery actions are locked to
                  protect finished work.
                </div>
              ) : isRecoverableStatus ? (
                <div className="space-y-4">
                  {/* Advisory AI Failure Diagnosis Panel */}
                  <div className="p-4 rounded-xl border border-white/[0.12] bg-white/[0.02] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white inline-flex items-center gap-1.5">
                        <Sparkles size={13} /> AI Recovery Advisor
                      </span>
                      <button
                        type="button"
                        disabled={!isOnline || diagnosing}
                        onClick={() => void handleDiagnoseFailure()}
                        className="liquid-glass rounded-full min-h-[34px] px-3.5 text-[11px] text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                      >
                        {diagnosing ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Sparkles size={12} />
                        )}
                        {diagnosis ? "Re-analyze" : "Diagnose Failure"}
                      </button>
                    </div>

                    {diagnosis ? (
                      <div className="space-y-2.5 text-xs">
                        <p className="text-white/75 leading-relaxed">
                          {diagnosis.rootCauseSummary}
                        </p>
                        {diagnosis.recommendedBackupExecutor && (
                          <div className="text-[11px] font-mono text-emerald-200">
                            Backup Ready: {diagnosis.recommendedBackupExecutor.name}
                          </div>
                        )}
                        <ul className="space-y-1 text-white/60">
                          {diagnosis.requiredHumanChecks.map((chk, idx) => (
                            <li key={idx}>• {chk}</li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={() => setRecoveryStrategy(diagnosis.recommendedStrategy)}
                          className="liquid-glass rounded-full min-h-[36px] px-4 text-[11px] font-medium text-white cursor-pointer"
                        >
                          Select Recommended: {diagnosis.recommendedStrategy.replace(/_/g, " ")}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-white/50">
                        Get an advisory breakdown of root cause, safe retry eligibility, and
                        compatible backup workers. AI never executes recovery automatically.
                      </p>
                    )}
                  </div>

                  <form
                  onSubmit={handleRecoverTask}
                  className="p-4 rounded-xl border border-white/[0.12] bg-white/[0.025] space-y-4"
                >
                  <div className="text-xs font-medium text-white flex items-center gap-2">
                    <RotateCcw size={14} /> Operator Recovery Action
                  </div>

                  <div>
                    <label
                      htmlFor="rec-strategy"
                      className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/45 mb-1.5"
                    >
                      Recovery Strategy
                    </label>
                    <select
                      id="rec-strategy"
                      value={recoveryStrategy}
                      onChange={(e) =>
                        setRecoveryStrategy(e.target.value as typeof recoveryStrategy)
                      }
                      className="w-full bg-black border border-white/[0.15] rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-white focus:outline-none focus:border-white/45"
                    >
                      <option value="RETRY_SAME">Retry Step Cleanly</option>
                      <option value="REASSIGN_EXECUTOR">Reassign to Backup Worker</option>
                      <option value="MANUAL_OVERRIDE">Resolve with Manual Override</option>
                      <option value="OPERATOR_ABORT">Stop This Step</option>
                    </select>
                  </div>

                  {needsOneTimeAck && (
                    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-300/35 bg-amber-400/[0.08] text-xs text-amber-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ackSideEffect}
                        onChange={(e) => setAckSideEffect(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-amber-300/50 bg-black"
                      />
                      <span>
                        <strong>One-Time Action Safety Check:</strong> I verified the external
                        system has not already processed this request before retrying.
                      </span>
                    </label>
                  )}

                  <div>
                    <label
                      htmlFor="rec-reason"
                      className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/45 mb-1.5"
                    >
                      Operator Reason (Recorded in Activity Log)
                    </label>
                    <textarea
                      id="rec-reason"
                      rows={2}
                      required
                      value={recoveryReason}
                      onChange={(e) => setRecoveryReason(e.target.value)}
                      placeholder="e.g., Confirmed provider timed out before charging; safe to retry."
                      className="w-full bg-black border border-white/[0.15] rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      busyAction !== null ||
                      !isOnline ||
                      recoveryReason.trim().length < 3 ||
                      (needsOneTimeAck && !ackSideEffect)
                    }
                    className="w-full bg-white text-black rounded-full min-h-[44px] px-5 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 cursor-pointer"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {busyAction === "recover" ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RotateCcw size={14} />
                    )}
                    Execute Recovery
                  </button>
                </form>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-white/[0.08] bg-white/[0.02] text-xs text-white/55">
                  This step does not currently require recovery. Use the Resilience Drill on the
                  Overview tab if you want to test recovery behavior.
                </div>
              )}

              {/* Execution Attempts */}
              <div className="space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                  Execution Attempts ({selectedAttempts.length})
                </div>
                {selectedAttempts.length === 0 ? (
                  <div className="text-xs text-white/45">No execution attempts yet.</div>
                ) : (
                  <div className="space-y-2">
                    {selectedAttempts.map((a) => (
                      <div
                        key={a.attempt_id}
                        className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02] flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-medium text-white">Attempt #{a.attempt_number}</div>
                          <div className="text-[11px] text-white/45">
                            {new Date(a.started_at).toLocaleString()}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/[0.06] text-white/75">
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recovery Operations History */}
              {selectedRecoveries.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                    Recovery History
                  </div>
                  {selectedRecoveries.map((r) => (
                    <div
                      key={r.recovery_id}
                      className="p-3.5 rounded-xl border border-white/[0.08] bg-white/[0.02] space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">
                          {r.strategy.replace(/_/g, " ")}
                        </span>
                        <span className="text-[10px] font-mono text-emerald-200">{r.status}</span>
                      </div>
                      <div className="text-white/60">{r.reason}</div>
                      <div className="text-[10px] font-mono text-white/35">
                        {new Date(r.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* STICKY FULL-BLEED EXECUTION HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/88 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            href="/dashboard"
            aria-label="Back to dashboard"
            className="min-w-[40px] min-h-[40px] rounded-full liquid-glass inline-flex items-center justify-center text-white/75 hover:text-white shrink-0"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full border ${wfBadge.classes}`}
              >
                <WfIcon size={12} /> {wfBadge.label}
              </span>
              <span className="text-[11px] font-mono text-white/45">
                {completedCount} of {totalCount} steps done ({progressPct}%)
              </span>
              {liveStreamConnected && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" /> Live
                </span>
              )}
              {detail.onchain && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border border-white/20 bg-white/[0.05] text-white/80">
                  Verifiable v{detail.onchain.definition_version} · {detail.onchain.sync_status}
                </span>
              )}
            </div>
            <h1
              className="text-lg sm:text-xl font-medium tracking-tight text-white truncate mt-1"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {wf.name}
            </h1>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Graph vs Stage List Switch */}
          <div className="liquid-glass rounded-full p-1 inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={`min-h-[34px] px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === "graph" ? "bg-white text-black" : "text-white/65 hover:text-white"
              }`}
            >
              <GitBranch size={13} /> Flow Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`min-h-[34px] px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === "list" ? "bg-white text-black" : "text-white/65 hover:text-white"
              }`}
            >
              <ListTree size={13} /> Stage List
            </button>
          </div>

          {failedTask && (
            <button
              type="button"
              onClick={() => setHighlightImpact((v) => !v)}
              className={`rounded-full min-h-[40px] px-4 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                highlightImpact
                  ? "bg-amber-400/20 border-amber-300/45 text-amber-100"
                  : "liquid-glass text-white/80 hover:text-white"
              }`}
            >
              <Eye size={13} /> {highlightImpact ? "Impact Highlight On" : "Highlight Blocked"}
            </button>
          )}

          {(wf.status === "DRAFT" || wf.status === "READY") && (
            <button
              type="button"
              disabled={busyAction !== null || !isOnline}
              onClick={() => void handleActivate()}
              className="bg-white text-black rounded-full min-h-[40px] px-5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/90 disabled:opacity-45 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {busyAction === "activate" ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Play size={13} />
              )}
              Approve &amp; Launch
            </button>
          )}

          {(wf.status === "ACTIVE" || wf.status === "RECOVERING") && (
            <button
              type="button"
              disabled={busyAction !== null || !isOnline}
              onClick={() => void handleWorkflowControl("pause")}
              className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/85 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              <Pause size={13} /> Pause
            </button>
          )}

          {wf.status === "PAUSED" && (
            <button
              type="button"
              disabled={busyAction !== null || !isOnline}
              onClick={() => void handleWorkflowControl("resume")}
              className="bg-white text-black rounded-full min-h-[40px] px-4 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              <Play size={13} /> Resume
            </button>
          )}

          {!["COMPLETED", "CANCELLED", "FAILED"].includes(wf.status) && !confirmCancel && (
            <button
              type="button"
              disabled={busyAction !== null || !isOnline}
              onClick={() => setConfirmCancel(true)}
              className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/65 hover:text-red-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <XCircle size={13} /> Cancel
            </button>
          )}

          <button
            type="button"
            aria-label="Refresh workflow"
            onClick={() => void loadWorkflow()}
            className="liquid-glass rounded-full min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </header>

      {/* Cancel confirmation strip */}
      {confirmCancel && (
        <div className="w-full px-5 sm:px-8 lg:px-10 py-3.5 border-b border-red-400/30 bg-red-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-red-100">
            Cancel remaining unfinished steps? Already completed steps remain safely preserved.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              className="liquid-glass rounded-full px-4 py-2 text-xs text-white cursor-pointer"
            >
              Keep Running
            </button>
            <button
              type="button"
              disabled={!isOnline || busyAction !== null}
              onClick={() => void handleWorkflowControl("cancel")}
              className="bg-red-500 text-white rounded-full px-4 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Confirm Cancel
            </button>
          </div>
        </div>
      )}

      {/* Feedback banners */}
      {errorMsg && (
        <div
          role="alert"
          className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-red-400/25 bg-red-500/10 text-xs text-red-200 flex items-center gap-2"
        >
          <AlertTriangle size={14} className="shrink-0" />
          {errorMsg}
        </div>
      )}

      {actionMsg && (
        <div className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-emerald-400/25 bg-emerald-400/10 text-xs text-emerald-100 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={14} className="shrink-0" />
            {actionMsg}
          </span>
          <button
            type="button"
            onClick={() => setActionMsg("")}
            className="text-white/60 hover:text-white cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* EDGE-TO-EDGE EXECUTION SPLIT */}
      <div className="flex-1 w-full grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT/CENTER: GRAPH CANVAS + MOBILE STAGE LIST + RECENT EVENTS */}
        <section className="xl:col-span-7 2xl:col-span-8 xl:border-r border-white/[0.08] flex flex-col min-w-0">
          {/* Objective & Progress Strip */}
          <div className="px-5 sm:px-8 lg:px-10 py-5 border-b border-white/[0.08] space-y-3">
            <p className="text-sm text-white/70 leading-relaxed">{wf.objective}</p>
            <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* FLOW GRAPH VIEW (Desktop Default / Explicit Toggle) */}
          <div className={`${showGraphClass} px-5 sm:px-8 lg:px-10 py-8 border-b border-white/[0.08] overflow-x-auto`}>
            <div className="flex items-stretch gap-5 min-w-max">
              {stages.map((stageTasks, sIdx) => (
                <div key={sIdx} className="flex items-center gap-5">
                  <div className="w-64 space-y-3">
                    <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/40 flex items-center justify-between">
                      <span>Stage {sIdx + 1}</span>
                      {stageTasks.length > 1 && <span>Parallel</span>}
                    </div>

                    <div className="space-y-3">
                      {stageTasks.map((task) => {
                        const meta = statusMeta(task.status);
                        const SIcon = meta.Icon;
                        const actor = actorMeta(task.executor_type);
                        const AIcon = actor.Icon;
                        const isSelected = selectedTaskId === task.task_id;
                        const isPreserved =
                          highlightImpact &&
                          impact?.preservedCompletedKeys.includes(task.task_key);
                        const isBlocked =
                          highlightImpact &&
                          impact?.blockedDownstreamKeys.includes(task.task_key);

                        return (
                          <button
                            key={task.task_id}
                            type="button"
                            onClick={() => handleSelectTask(task.task_id)}
                            className={`w-full text-left liquid-glass-node rounded-2xl p-4 border transition-all cursor-pointer space-y-3 ${
                              isSelected
                                ? "border-white ring-1 ring-white/40"
                                : isPreserved
                                ? "border-emerald-400/55 bg-emerald-400/[0.07]"
                                : isBlocked
                                ? "border-amber-300/45 opacity-80"
                                : "border-white/[0.1] hover:border-white/30"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border ${meta.classes}`}
                              >
                                <SIcon size={11} /> {meta.label}
                              </span>
                              <span className="text-[10px] font-mono text-white/40">
                                #{task.attempt_count}
                              </span>
                            </div>

                            <div>
                              <div className="text-sm font-medium text-white leading-snug">
                                {task.title}
                              </div>
                              <div className="text-[11px] text-white/50 mt-1 inline-flex items-center gap-1.5">
                                <AIcon size={12} /> {actor.label}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
                              <span className="text-[10px] font-mono text-white/50">
                                {safetyBadgeLabel(task.side_effect_class)}
                              </span>
                              {isPreserved && (
                                <span className="ml-auto text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200">
                                  Preserved
                                </span>
                              )}
                              {isBlocked && (
                                <span className="ml-auto text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200">
                                  Blocked Downstream
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {sIdx < stages.length - 1 && (
                    <div className="flex items-center text-white/25 pt-5">
                      <div className="w-6 h-px bg-white/20" />
                      <ArrowRight size={14} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* ACCESSIBLE STAGE LIST VIEW (Mobile Default / Explicit Toggle) */}
          <div className={`${showListClass} border-b border-white/[0.08] divide-y divide-white/[0.08]`}>
            {stages.map((stageTasks, sIdx) => (
              <div key={sIdx}>
                <div className="px-5 sm:px-8 py-2.5 bg-white/[0.02] text-[10px] font-mono uppercase tracking-[0.18em] text-white/45 flex items-center justify-between">
                  <span>Stage {sIdx + 1}</span>
                  <span>{stageTasks.length} step(s)</span>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {stageTasks.map((task) => {
                    const meta = statusMeta(task.status);
                    const SIcon = meta.Icon;
                    const actor = actorMeta(task.executor_type);
                    const isSelected = selectedTaskId === task.task_id;
                    const isPreserved =
                      highlightImpact && impact?.preservedCompletedKeys.includes(task.task_key);
                    const isBlocked =
                      highlightImpact && impact?.blockedDownstreamKeys.includes(task.task_key);

                    return (
                      <button
                        key={task.task_id}
                        type="button"
                        onClick={() => handleSelectTask(task.task_id)}
                        className={`w-full text-left px-5 sm:px-8 py-4 min-h-[72px] flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                          isSelected ? "bg-white/[0.07]" : "hover:bg-white/[0.03]"
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border ${meta.classes}`}
                            >
                              <SIcon size={11} /> {meta.label}
                            </span>
                            {isPreserved && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200">
                                Preserved
                              </span>
                            )}
                            {isBlocked && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200">
                                Blocked
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-medium text-white truncate">
                            {task.title}
                          </div>
                          <div className="text-xs text-white/50">
                            {actor.label} · {safetyBadgeLabel(task.side_effect_class)} · Attempt #
                            {task.attempt_count}
                          </div>
                        </div>
                        <ArrowRight size={15} className="text-white/35 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* CHRONOLOGICAL WORKFLOW ACTIVITY STREAM */}
          <div className="px-5 sm:px-8 lg:px-10 py-6 space-y-4">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
              <History size={13} /> Execution Timeline ({detail.events.length})
            </div>

            {detail.events.length === 0 ? (
              <p className="text-xs text-white/45">No execution events recorded yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {detail.events.slice(0, 12).map((ev) => (
                  <div
                    key={ev.event_id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div className="text-white/85">{formatEventType(ev.event_type)}</div>
                    <div className="text-[11px] font-mono text-white/40">
                      {ev.occurred_at ? new Date(ev.occurred_at).toLocaleString() : "—"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* DESKTOP RIGHT EDGE-TO-EDGE TASK INSPECTOR */}
        <aside className="hidden xl:flex xl:flex-col xl:col-span-5 2xl:col-span-4 bg-white/[0.015] sticky top-16 h-[calc(100vh-4rem)]">
          {renderInspectorBody()}
        </aside>
      </div>

      {/* MOBILE / TABLET FULL-SCREEN INSPECTOR SHEET */}
      {mobileDrawerOpen && selectedTask && (
        <div className="xl:hidden fixed inset-0 z-50 bg-black/95 backdrop-blur-2xl flex flex-col">
          {renderInspectorBody()}
        </div>
      )}
    </div>
  );
}
