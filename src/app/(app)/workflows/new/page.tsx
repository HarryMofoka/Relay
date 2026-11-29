"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bot,
  CheckCircle2,
  Cpu,
  HardDrive,
  Loader2,
  Play,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  WifiOff,
  Wrench,
} from "lucide-react";
import { useWorkspace } from "@/components/app/AppShell";
import { usePwa } from "@/components/PwaRegistrar";
import { RangeSlider } from "@/components/ui/RangeSlider";
import { extractApiError } from "@/lib/api/client-error";
import {
  deleteLocalWorkflowDraft,
  listLocalWorkflowDrafts,
  saveLocalWorkflowDraft,
} from "@/lib/pwa/offline-store";
import type { DependencyDraft, ExecutorType, SideEffectClass, TaskDraft } from "@/lib/engine/types";

interface CapabilityOption {
  slug: string;
  label: string;
  defaultActor: ExecutorType;
  defaultSafety: SideEffectClass;
}

const CAPABILITY_OPTIONS: CapabilityOption[] = [
  {
    slug: "docs.extract_entities@1.4.0",
    label: "Extract Fields from Documents",
    defaultActor: "AI_AGENT",
    defaultSafety: "NONE",
  },
  {
    slug: "ai.draft_summary@1.2.0",
    label: "Draft Executive Summary",
    defaultActor: "AI_AGENT",
    defaultSafety: "NONE",
  },
  {
    slug: "rules.validate_dataset@1.0.0",
    label: "Validate Business Rules",
    defaultActor: "APP_SERVICE",
    defaultSafety: "NONE",
  },
  {
    slug: "http.fetch_data@1.0.0",
    label: "Fetch Data from Connected App",
    defaultActor: "APP_SERVICE",
    defaultSafety: "IDEMPOTENT_EXTERNAL",
  },
  {
    slug: "human.approval@1.0.0",
    label: "Human Review & Sign-Off",
    defaultActor: "HUMAN",
    defaultSafety: "NONE",
  },
  {
    slug: "billing.provision@2.1.0",
    label: "Billing or Payout Action",
    defaultActor: "APP_SERVICE",
    defaultSafety: "NON_IDEMPOTENT_EXTERNAL",
  },
  {
    slug: "cms.publish_entry@1.1.0",
    label: "Publish Update to Channel",
    defaultActor: "APP_SERVICE",
    defaultSafety: "NON_IDEMPOTENT_EXTERNAL",
  },
];

const QUICK_OBJECTIVES = [
  {
    label: "Invoice Verification & Payout",
    text: "Extract vendor invoice totals, verify against purchase order budget, pause for finance lead review, then trigger external payout.",
  },
  {
    label: "Client Onboarding & Billing",
    text: "Read incoming client onboarding documents, validate required fields, pause for compliance review, then provision CRM and billing account.",
  },
  {
    label: "Weekly Executive Brief",
    text: "Gather operational KPI snapshots, draft a structured executive summary, route for editorial review, then publish to workspace channels.",
  },
];

interface ClarifyingQuestion {
  id: string;
  question: string;
  suggestedDefault: string;
}

interface ClientPreflightResult {
  valid: boolean;
  issues: string[];
  stages: string[][];
  humanGateCount: number;
  oneTimeActionCount: number;
}

function runClientPreflight(
  name: string,
  objective: string,
  tasks: TaskDraft[],
  dependencies: DependencyDraft[]
): ClientPreflightResult {
  const issues: string[] = [];
  if (name.trim().length < 2) issues.push("Add a workflow name (at least 2 characters).");
  if (objective.trim().length < 5) issues.push("Describe the workflow objective (at least 5 characters).");
  if (tasks.length === 0) issues.push("Add at least one step to the workflow.");

  const keys = new Set<string>();
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const t of tasks) {
    if (!t.title.trim()) {
      issues.push(`Step "${t.taskKey}" needs a clear title.`);
    }
    if (keys.has(t.taskKey)) {
      issues.push(`Duplicate step key "${t.taskKey}" detected.`);
    }
    keys.add(t.taskKey);
    adj.set(t.taskKey, []);
    inDegree.set(t.taskKey, 0);
  }

  for (const dep of dependencies) {
    if (dep.upstreamTaskKey === dep.downstreamTaskKey) {
      issues.push(`Step "${dep.upstreamTaskKey}" cannot wait on itself.`);
      continue;
    }
    if (!keys.has(dep.upstreamTaskKey) || !keys.has(dep.downstreamTaskKey)) {
      continue;
    }
    adj.get(dep.upstreamTaskKey)?.push(dep.downstreamTaskKey);
    inDegree.set(dep.downstreamTaskKey, (inDegree.get(dep.downstreamTaskKey) ?? 0) + 1);
  }

  const stages: string[][] = [];
  let frontier = Array.from(inDegree.entries())
    .filter(([, deg]) => deg === 0)
    .map(([k]) => k);
  let visited = 0;

  while (frontier.length > 0) {
    stages.push(frontier);
    const nextFrontier: string[] = [];
    for (const key of frontier) {
      visited += 1;
      for (const down of adj.get(key) ?? []) {
        const nextDeg = (inDegree.get(down) ?? 1) - 1;
        inDegree.set(down, nextDeg);
        if (nextDeg === 0) nextFrontier.push(down);
      }
    }
    frontier = nextFrontier;
  }

  if (tasks.length > 0 && visited !== tasks.length) {
    issues.push("Circular dependency detected. Remove the loop so steps flow in one direction.");
  }

  const humanGateCount = tasks.filter((t) => t.executorType === "HUMAN").length;
  const oneTimeActionCount = tasks.filter((t) => t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL").length;

  return {
    valid: issues.length === 0,
    issues,
    stages,
    humanGateCount,
    oneTimeActionCount,
  };
}

function defaultManualTasks(): TaskDraft[] {
  return [
    {
      taskKey: "step_1",
      title: "Extract & Structure Input",
      description: "Read incoming files and prepare structured fields for review.",
      capabilitySlug: "docs.extract_entities@1.4.0",
      executorType: "AI_AGENT",
      sideEffectClass: "NONE",
      maxAttempts: 3,
      leaseDurationSec: 60,
    },
    {
      taskKey: "step_2",
      title: "Team Lead Review",
      description: "Pause for human confirmation before running external actions.",
      capabilitySlug: "human.approval@1.0.0",
      executorType: "HUMAN",
      sideEffectClass: "NONE",
      maxAttempts: 1,
      leaseDurationSec: 3600,
    },
    {
      taskKey: "step_3",
      title: "Update Connected Service",
      description: "Send approved output once with duplicate protection enabled.",
      capabilitySlug: "billing.provision@2.1.0",
      executorType: "APP_SERVICE",
      sideEffectClass: "NON_IDEMPOTENT_EXTERNAL",
      maxAttempts: 1,
      leaseDurationSec: 45,
    },
  ];
}

function defaultManualDeps(): DependencyDraft[] {
  return [
    { upstreamTaskKey: "step_1", downstreamTaskKey: "step_2" },
    { upstreamTaskKey: "step_2", downstreamTaskKey: "step_3" },
  ];
}

function actorLabel(actor: ExecutorType): string {
  if (actor === "AI_AGENT") return "AI Agent";
  if (actor === "HUMAN") return "Human Reviewer";
  return "Connected App";
}

function safetyLabel(safety: SideEffectClass): string {
  if (safety === "NONE") return "Read-Only";
  if (safety === "IDEMPOTENT_EXTERNAL") return "Safe Retry";
  return "One-Time Action";
}

function WorkflowBuilderInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftParam = searchParams.get("draft");

  const { activeWorkspace, refreshBadges } = useWorkspace();
  const { isOnline } = usePwa();

  const [mode, setMode] = useState<"AI_ASSISTED" | "MANUAL">("AI_ASSISTED");
  const [name, setName] = useState("Client Onboarding & Provisioning Flow");
  const [objective, setObjective] = useState("");
  const [requireHumanApproval, setRequireHumanApproval] = useState(true);
  const [tasks, setTasks] = useState<TaskDraft[]>(defaultManualTasks);
  const [dependencies, setDependencies] = useState<DependencyDraft[]>(defaultManualDeps);

  const [planning, setPlanning] = useState(false);
  const [planProvider, setPlanProvider] = useState<string | null>(null);
  const [clarifyingQuestions, setClarifyingQuestions] = useState<ClarifyingQuestion[]>([]);
  const [humanPlanApproved, setHumanPlanApproved] = useState(false);

  const [activeLocalDraftId, setActiveLocalDraftId] = useState<string | null>(null);
  const [localSaveNotice, setLocalSaveNotice] = useState<string>("");
  const [submitting, setSubmitting] = useState<"save" | "launch" | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const loadLocalDraft = useCallback(async () => {
    if (!draftParam || !activeWorkspace) return;
    const all = await listLocalWorkflowDrafts(activeWorkspace.workspace_id);
    const match = all.find((d) => d.local_draft_id === draftParam);
    if (match) {
      setName(match.name);
      setObjective(match.objective);
      if (match.mode) setMode(match.mode);
      if (Array.isArray(match.tasks) && match.tasks.length > 0) setTasks(match.tasks);
      if (Array.isArray(match.dependencies)) setDependencies(match.dependencies);
      setActiveLocalDraftId(match.local_draft_id);
      setLocalSaveNotice(`Loaded local draft saved ${new Date(match.saved_at).toLocaleString()} (stored on this device only).`);
    }
  }, [draftParam, activeWorkspace]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadLocalDraft();
    }, 0);
    return () => clearTimeout(t);
  }, [loadLocalDraft]);

  const preflight = useMemo(
    () => runClientPreflight(name, objective, tasks, dependencies),
    [name, objective, tasks, dependencies]
  );

  const taskByKey = useMemo(() => new Map(tasks.map((t) => [t.taskKey, t])), [tasks]);

  const handleGeneratePlan = async (customObjective?: string) => {
    if (!activeWorkspace || !isOnline) return;
    const promptText = (customObjective ?? objective).trim();
    if (promptText.length < 5) {
      setErrorMsg("Describe what you want this workflow to achieve (at least 5 characters).");
      return;
    }

    setPlanning(true);
    setErrorMsg("");
    setHumanPlanApproved(false);

    try {
      const res = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objective: promptText,
          requireHumanApproval,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(extractApiError(data, "Could not draft workflow plan.").message);
        return;
      }

      setName(data.suggestedName || name);
      setTasks(Array.isArray(data.tasks) ? data.tasks : []);
      setDependencies(Array.isArray(data.dependencies) ? data.dependencies : []);
      setClarifyingQuestions(Array.isArray(data.clarifyingQuestions) ? data.clarifyingQuestions : []);
      setPlanProvider(
        data.providerUsed === "gemini" ? "Gemini Structured Planner" : "RELAY Built-in Planner"
      );
    } catch {
      setErrorMsg("Network interrupted while drafting plan.");
    } finally {
      setPlanning(false);
    }
  };

  const handleApplyClarification = (answer: string) => {
    const updated = `${objective.trim()} — ${answer}`.trim();
    setObjective(updated);
    setClarifyingQuestions([]);
    void handleGeneratePlan(updated);
  };

  const handleAddStep = () => {
    const nextIdx = tasks.length + 1;
    let candidateKey = `step_${nextIdx}`;
    let counter = nextIdx;
    while (tasks.some((t) => t.taskKey === candidateKey)) {
      counter += 1;
      candidateKey = `step_${counter}`;
    }

    const prevKey = tasks[tasks.length - 1]?.taskKey;
    const newTask: TaskDraft = {
      taskKey: candidateKey,
      title: `New Step ${counter}`,
      description: "",
      capabilitySlug: "rules.validate_dataset@1.0.0",
      executorType: "APP_SERVICE",
      sideEffectClass: "NONE",
      maxAttempts: 3,
      leaseDurationSec: 60,
    };

    setTasks((prev) => [...prev, newTask]);
    if (prevKey) {
      setDependencies((prev) => [
        ...prev,
        { upstreamTaskKey: prevKey, downstreamTaskKey: candidateKey },
      ]);
    }
    setHumanPlanApproved(false);
  };

  const handleUpdateTask = (taskKey: string, patch: Partial<TaskDraft>) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.taskKey !== taskKey) return t;
        const next = { ...t, ...patch };
        if (patch.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL") {
          next.maxAttempts = 1;
        }
        return next;
      })
    );
    setHumanPlanApproved(false);
  };

  const handleRemoveTask = (taskKey: string) => {
    setTasks((prev) => prev.filter((t) => t.taskKey !== taskKey));
    setDependencies((prev) =>
      prev.filter((d) => d.upstreamTaskKey !== taskKey && d.downstreamTaskKey !== taskKey)
    );
    setHumanPlanApproved(false);
  };

  const handleMoveTask = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= tasks.length) return;
    setTasks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const toggleDependency = (upstreamTaskKey: string, downstreamTaskKey: string) => {
    setDependencies((prev) => {
      const exists = prev.some(
        (d) =>
          d.upstreamTaskKey === upstreamTaskKey && d.downstreamTaskKey === downstreamTaskKey
      );
      if (exists) {
        return prev.filter(
          (d) =>
            !(
              d.upstreamTaskKey === upstreamTaskKey &&
              d.downstreamTaskKey === downstreamTaskKey
            )
        );
      }
      return [...prev, { upstreamTaskKey, downstreamTaskKey }];
    });
    setHumanPlanApproved(false);
  };

  const handleSaveLocalOfflineDraft = async () => {
    if (!activeWorkspace) return;
    const draftId = activeLocalDraftId ?? `draft-${Date.now()}`;
    const ok = await saveLocalWorkflowDraft({
      local_draft_id: draftId,
      workspace_id: activeWorkspace.workspace_id,
      name: name.trim() || "Untitled Draft",
      objective: objective.trim() || "Saved on device",
      mode,
      tasks,
      dependencies,
    });
    if (ok) {
      setActiveLocalDraftId(draftId);
      setLocalSaveNotice("Saved on this device only. Reconnect to save or launch in your workspace.");
    } else {
      setErrorMsg("Browser storage is unavailable on this device.");
    }
  };

  const handlePersistWorkflow = async (launchAfterSave: boolean) => {
    if (!activeWorkspace) return;
    if (!isOnline) {
      await handleSaveLocalOfflineDraft();
      return;
    }
    if (!preflight.valid) {
      setErrorMsg(preflight.issues[0] || "Fix pre-flight issues before continuing.");
      return;
    }
    if (launchAfterSave && !humanPlanApproved) {
      setErrorMsg("Confirm your review before launching this workflow.");
      return;
    }

    setSubmitting(launchAfterSave ? "launch" : "save");
    setErrorMsg("");

    try {
      const createRes = await fetch(`/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          objective: objective.trim(),
          authoringMode: mode,
          tasks: tasks.map((t) => ({
            taskKey: t.taskKey,
            title: t.title.trim(),
            description: t.description ?? "",
            capabilitySlug: t.capabilitySlug,
            executorType: t.executorType,
            sideEffectClass: t.sideEffectClass,
            maxAttempts: t.maxAttempts ?? (t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL" ? 1 : 3),
            leaseDurationSec: t.leaseDurationSec ?? 60,
            verificationRequirements: t.verificationRequirements,
          })),
          dependencies,
        }),
      });

      const created = await createRes.json();
      if (!createRes.ok) {
        setErrorMsg(extractApiError(created, "Could not save workflow.").message);
        return;
      }

      const workflowId = created.workflow?.workflow_id as string | undefined;
      if (!workflowId) {
        setErrorMsg("Workflow saved, but no identifier was returned.");
        return;
      }

      if (activeLocalDraftId) {
        await deleteLocalWorkflowDraft(activeLocalDraftId);
      }

      if (launchAfterSave) {
        const actRes = await fetch(
          `/api/v1/workspaces/${activeWorkspace.workspace_id}/workflows/${workflowId}/activate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ humanPlanApprovalAcknowledged: true }),
          }
        );
        const actData = await actRes.json();
        if (!actRes.ok) {
          // Keep the error visible on this page instead of immediately redirecting away
          setErrorMsg(
            `${extractApiError(actData, "Draft saved, but launch was blocked.").message} Your draft is saved — fix any issue and launch from your dashboard.`
          );
          return;
        }
        await refreshBadges();
      }

      router.push(`/workflows/${workflowId}`);
    } catch {
      setErrorMsg("Network interrupted while saving workflow.");
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] lg:min-h-screen flex flex-col">
      {/* FULL-BLEED STICKY HEADER */}
      <header className="sticky top-14 lg:top-0 z-20 w-full px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] bg-black/85 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            href="/dashboard"
            aria-label="Back to dashboard"
            className="min-w-[40px] min-h-[40px] rounded-full liquid-glass inline-flex items-center justify-center text-white/75 hover:text-white shrink-0"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
              Workflow Studio · {activeWorkspace?.name ?? "Workspace"}
            </div>
            <h1
              className="text-xl sm:text-2xl font-medium tracking-tight text-white truncate"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Build a{" "}
              <span
                className="italic font-normal text-white/90"
                style={{ fontFamily: "'Instrument Serif', serif" }}
              >
                step-by-step
              </span>{" "}
              workflow
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mode Switcher */}
          <div
            role="tablist"
            aria-label="Authoring mode"
            className="liquid-glass rounded-full p-1 inline-flex items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "AI_ASSISTED"}
              onClick={() => setMode("AI_ASSISTED")}
              className={`min-h-[36px] px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === "AI_ASSISTED"
                  ? "bg-white text-black"
                  : "text-white/65 hover:text-white"
              }`}
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              <Sparkles size={13} /> AI Planner
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "MANUAL"}
              onClick={() => setMode("MANUAL")}
              className={`min-h-[36px] px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === "MANUAL" ? "bg-white text-black" : "text-white/65 hover:text-white"
              }`}
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              <Wrench size={13} /> Manual Builder
            </button>
          </div>

          <button
            type="button"
            onClick={handleSaveLocalOfflineDraft}
            className="liquid-glass rounded-full min-h-[40px] px-4 text-xs text-white/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <HardDrive size={13} /> Save on Device
          </button>
        </div>
      </header>

      {/* Local Draft Notice / Error Banner */}
      {localSaveNotice && (
        <div className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-white/[0.08] bg-white/[0.04] text-xs text-white/80 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <HardDrive size={14} className="text-white/70 shrink-0" />
            {localSaveNotice}
          </span>
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-1 rounded-full bg-white/10 text-white/75 shrink-0">
            Saved on this device only
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="w-full px-5 sm:px-8 lg:px-10 py-3 border-b border-red-400/25 bg-red-500/10 text-xs text-red-200 flex items-center gap-2"
        >
          <AlertTriangle size={14} className="shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* EDGE-TO-EDGE FULL-SCREEN 2-PANE STUDIO */}
      <div className="flex-1 w-full grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT PANE: OBJECTIVE + AI PLANNER + STEP EDITOR */}
        <section className="xl:col-span-7 border-b xl:border-b-0 xl:border-r border-white/[0.08] flex flex-col">
          {/* Workflow Basics */}
          <div className="px-5 sm:px-8 lg:px-10 py-6 border-b border-white/[0.08] space-y-5">
            <div>
              <label
                htmlFor="wf-name"
                className="block text-[11px] font-mono uppercase tracking-[0.16em] text-white/45 mb-2"
              >
                Workflow Name
              </label>
              <input
                id="wf-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Invoice Verification & Payout Flow"
                className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="wf-objective"
                  className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45"
                >
                  Plain-English Objective
                </label>
                {planProvider && (
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/50">
                    Drafted via {planProvider}
                  </span>
                )}
              </div>
              <textarea
                id="wf-objective"
                rows={3}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Describe what needs to happen from start to finish — including which steps AI drafts, where a person reviews, and which app finishes the job..."
                className="w-full bg-white/[0.03] border border-white/[0.12] rounded-xl px-4 py-3 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/45 resize-y"
              />
            </div>

            {mode === "AI_ASSISTED" && (
              <div className="space-y-4 pt-1">
                {/* Quick Starter Prompts */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-white/45 mr-1">Try an example:</span>
                  {QUICK_OBJECTIVES.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        setObjective(q.text);
                        setName(q.label);
                      }}
                      className="text-xs px-3 py-1.5 rounded-full border border-white/[0.12] bg-white/[0.02] text-white/70 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                  <label className="inline-flex items-center gap-2.5 text-xs text-white/75 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={requireHumanApproval}
                      onChange={(e) => setRequireHumanApproval(e.target.checked)}
                      className="w-4 h-4 rounded border-white/25 bg-black text-white focus:ring-white/30"
                    />
                    Include a human approval gate before external actions
                  </label>

                  <button
                    type="button"
                    disabled={planning || !isOnline}
                    onClick={() => void handleGeneratePlan()}
                    className="bg-white text-black rounded-full min-h-[44px] px-6 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-45 transition-all cursor-pointer shrink-0"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {planning ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    {planning ? "Drafting Plan..." : "Draft Plan with AI"}
                  </button>
                </div>

                {/* DEC-002 Guardrail Callout */}
                <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-white/[0.09] bg-white/[0.02] text-xs text-white/65">
                  <ShieldCheck size={15} className="text-white/80 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white font-medium">Draft-only AI planning:</strong> AI
                    proposes editable steps and dependencies only. Nothing runs or calls external
                    services until you explicitly approve and launch.
                  </span>
                </div>

                {/* Clarifying Questions */}
                {clarifyingQuestions.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-amber-200/80">
                      Quick Clarifications Recommended
                    </div>
                    {clarifyingQuestions.map((cq) => (
                      <div
                        key={cq.id}
                        className="p-4 rounded-xl border border-amber-300/20 bg-amber-400/[0.05] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-medium text-white">{cq.question}</div>
                          <div className="text-xs text-white/55 mt-0.5">
                            Suggested: {cq.suggestedDefault}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyClarification(cq.suggestedDefault)}
                          className="liquid-glass rounded-full px-4 py-2 text-xs text-white hover:bg-white/10 shrink-0 cursor-pointer"
                        >
                          Use suggestion
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP SEQUENCE EDITOR */}
          <div className="flex-1 flex flex-col">
            <div className="px-5 sm:px-8 lg:px-10 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <h2
                  className="text-sm font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Workflow Steps ({tasks.length})
                </h2>
                <p className="text-xs text-white/50 mt-0.5">
                  Edit any step, assign who performs it, and configure what must finish first.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddStep}
                className="liquid-glass rounded-full min-h-[40px] px-4 text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-white/[0.08] cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <Plus size={14} /> Add Step
              </button>
            </div>

            <div className="divide-y divide-white/[0.08]">
              {tasks.map((task, idx) => {
                const selectedUpstreams = dependencies
                  .filter((d) => d.downstreamTaskKey === task.taskKey)
                  .map((d) => d.upstreamTaskKey);
                const otherSteps = tasks.filter((o) => o.taskKey !== task.taskKey);

                return (
                  <div key={task.taskKey} className="px-5 sm:px-8 lg:px-10 py-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.06] text-white/70 shrink-0">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <input
                          type="text"
                          aria-label={`Step ${idx + 1} title`}
                          value={task.title}
                          onChange={(e) => handleUpdateTask(task.taskKey, { title: e.target.value })}
                          placeholder="Step title"
                          className="w-full bg-transparent border-b border-white/[0.12] focus:border-white/50 pb-1 text-base sm:text-sm font-medium text-white focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label="Move step up"
                          disabled={idx === 0}
                          onClick={() => handleMoveTask(idx, -1)}
                          className="p-2 rounded-lg text-white/50 hover:text-white disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Move step down"
                          disabled={idx === tasks.length - 1}
                          onClick={() => handleMoveTask(idx, 1)}
                          className="p-2 rounded-lg text-white/50 hover:text-white disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Remove step"
                          disabled={tasks.length <= 1}
                          onClick={() => handleRemoveTask(task.taskKey)}
                          className="p-2 rounded-lg text-white/45 hover:text-red-300 disabled:opacity-25 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      aria-label={`Step ${idx + 1} description`}
                      value={task.description ?? ""}
                      onChange={(e) =>
                        handleUpdateTask(task.taskKey, { description: e.target.value })
                      }
                      placeholder="Short note describing what this step produces or checks..."
                      className="w-full bg-white/[0.025] border border-white/[0.08] rounded-lg px-3 py-2 text-base sm:text-xs text-white/80 placeholder:text-white/30 focus:outline-none focus:border-white/35"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 mb-1">
                          Performed By
                        </label>
                        <select
                          value={task.executorType}
                          onChange={(e) =>
                            handleUpdateTask(task.taskKey, {
                              executorType: e.target.value as ExecutorType,
                            })
                          }
                          className="w-full bg-white/[0.04] border border-white/[0.12] rounded-lg px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-white/40"
                        >
                          <option value="AI_AGENT" className="bg-black text-white">
                            AI Agent
                          </option>
                          <option value="HUMAN" className="bg-black text-white">
                            Human Reviewer
                          </option>
                          <option value="APP_SERVICE" className="bg-black text-white">
                            Connected App
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 mb-1">
                          Capability
                        </label>
                        <select
                          value={task.capabilitySlug}
                          onChange={(e) => {
                            const opt = CAPABILITY_OPTIONS.find((c) => c.slug === e.target.value);
                            handleUpdateTask(task.taskKey, {
                              capabilitySlug: e.target.value,
                              ...(opt
                                ? {
                                    executorType: opt.defaultActor,
                                    sideEffectClass: opt.defaultSafety,
                                  }
                                : {}),
                            });
                          }}
                          className="w-full bg-white/[0.04] border border-white/[0.12] rounded-lg px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-white/40"
                        >
                          {CAPABILITY_OPTIONS.map((c) => (
                            <option key={c.slug} value={c.slug} className="bg-black text-white">
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 mb-1">
                          Safety Level
                        </label>
                        <select
                          value={task.sideEffectClass}
                          onChange={(e) =>
                            handleUpdateTask(task.taskKey, {
                              sideEffectClass: e.target.value as SideEffectClass,
                            })
                          }
                          className="w-full bg-white/[0.04] border border-white/[0.12] rounded-lg px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-white/40"
                        >
                          <option value="NONE" className="bg-black text-white">
                            Read-Only
                          </option>
                          <option value="IDEMPOTENT_EXTERNAL" className="bg-black text-white">
                            Safe Retry
                          </option>
                          <option value="NON_IDEMPOTENT_EXTERNAL" className="bg-black text-white">
                            One-Time Action
                          </option>
                        </select>
                      </div>
                    </div>

                    {/* Custom-Made Liquid-Glass Sliders for Step Execution Bounds */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <RangeSlider
                        id={`step-attempts-${task.taskKey}`}
                        label="Max Attempts"
                        value={
                          task.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL"
                            ? 1
                            : (task.maxAttempts ?? 3)
                        }
                        min={1}
                        max={8}
                        step={1}
                        unit="tries"
                        disabled={task.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL"}
                        helperText={
                          task.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL"
                            ? "Locked at 1 for One-Time Actions"
                            : "Automatic retry cap"
                        }
                        onChange={(val) =>
                          handleUpdateTask(task.taskKey, { maxAttempts: val })
                        }
                      />

                      <RangeSlider
                        id={`step-timeout-${task.taskKey}`}
                        label="Step Lease Timeout"
                        value={task.leaseDurationSec ?? 60}
                        min={15}
                        max={3600}
                        step={15}
                        unit="sec"
                        helperText="Stall detection window"
                        onChange={(val) =>
                          handleUpdateTask(task.taskKey, { leaseDurationSec: val })
                        }
                      />
                    </div>

                    {/* Upstream dependency toggles */}
                    {otherSteps.length > 0 && (
                      <div className="pt-1">
                        <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 mb-1.5">
                          Waits For Previous Steps
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {otherSteps.map((other) => {
                            const checked = selectedUpstreams.includes(other.taskKey);
                            return (
                              <button
                                key={other.taskKey}
                                type="button"
                                onClick={() => toggleDependency(other.taskKey, task.taskKey)}
                                className={`text-[11px] px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                                  checked
                                    ? "bg-white text-black border-white font-medium"
                                    : "bg-white/[0.02] text-white/60 border-white/[0.1] hover:border-white/30"
                                }`}
                              >
                                {checked ? "✓ " : "+ "}
                                {other.title || other.taskKey}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT PANE: LIVE PRE-FLIGHT CHECKS + STAGE PREVIEW + LAUNCH GATE */}
        <aside className="xl:col-span-5 bg-white/[0.015] flex flex-col justify-between">
          <div className="divide-y divide-white/[0.08]">
            {/* Pre-flight check strip */}
            <div className="px-5 sm:px-8 py-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-medium text-white"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Pre-Flight Safety Check
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full ${
                    preflight.valid
                      ? "bg-emerald-400/15 text-emerald-200 border border-emerald-400/30"
                      : "bg-amber-400/15 text-amber-200 border border-amber-400/30"
                  }`}
                >
                  {preflight.valid ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                  {preflight.valid ? "Ready to Save" : `${preflight.issues.length} Issue(s)`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-xl border border-white/[0.08] bg-black/50">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                    Stages
                  </div>
                  <div className="text-lg font-medium text-white mt-0.5">
                    {preflight.stages.length}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-white/[0.08] bg-black/50">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                    Approvals
                  </div>
                  <div className="text-lg font-medium text-white mt-0.5">
                    {preflight.humanGateCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-white/[0.08] bg-black/50">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40">
                    One-Time
                  </div>
                  <div className="text-lg font-medium text-white mt-0.5">
                    {preflight.oneTimeActionCount}
                  </div>
                </div>
              </div>

              {preflight.issues.length > 0 && (
                <ul className="space-y-1.5 text-xs text-amber-200/90">
                  {preflight.issues.map((iss, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                      <span>{iss}</span>
                    </li>
                  ))}
                </ul>
              )}

              {preflight.oneTimeActionCount > 0 && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-amber-300/20 bg-amber-400/[0.05] text-xs text-amber-100/90">
                  <ShieldAlert size={15} className="shrink-0 mt-0.5 text-amber-200" />
                  <span>
                    Contains {preflight.oneTimeActionCount} One-Time Action step(s). If an external
                    timeout occurs, RELAY automatically blocks blind retries to prevent duplicate
                    charges or dispatches.
                  </span>
                </div>
              )}
            </div>

            {/* Stage-by-Stage Visual Preview */}
            <div className="px-5 sm:px-8 py-6 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                Execution Stage Preview
              </div>

              {preflight.stages.length === 0 ? (
                <div className="text-xs text-white/45 py-4">
                  Fix circular dependencies or add steps to preview execution stages.
                </div>
              ) : (
                <div className="space-y-3">
                  {preflight.stages.map((stageKeys, sIdx) => (
                    <div key={sIdx} className="relative">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/45">
                          Stage {sIdx + 1}
                        </span>
                        <span className="h-px flex-1 bg-white/[0.08]" />
                        {stageKeys.length > 1 && (
                          <span className="text-[10px] font-mono text-white/40">
                            Runs in parallel
                          </span>
                        )}
                      </div>

                      <div className="space-y-2">
                        {stageKeys.map((key) => {
                          const t = taskByKey.get(key);
                          if (!t) return null;
                          const ActorIcon =
                            t.executorType === "AI_AGENT"
                              ? Bot
                              : t.executorType === "HUMAN"
                              ? UserCheck
                              : Cpu;
                          return (
                            <div
                              key={key}
                              className="liquid-glass-node rounded-xl border border-white/[0.1] px-4 py-3 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center text-white/80 shrink-0">
                                  <ActorIcon size={15} />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-white truncate">
                                    {t.title || t.taskKey}
                                  </div>
                                  <div className="text-[11px] text-white/45 truncate">
                                    {actorLabel(t.executorType)}
                                  </div>
                                </div>
                              </div>

                              <span
                                className={`text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 border ${
                                  t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL"
                                    ? "border-amber-300/35 bg-amber-400/10 text-amber-200"
                                    : "border-white/[0.12] bg-white/[0.04] text-white/65"
                                }`}
                              >
                                {safetyLabel(t.sideEffectClass)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {sIdx < preflight.stages.length - 1 && (
                        <div className="flex justify-center py-1">
                          <div className="w-px h-4 bg-white/25" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* STICKY BOTTOM HUMAN APPROVAL & LAUNCH BAR */}
          <div className="sticky bottom-16 lg:bottom-0 px-5 sm:px-8 py-5 border-t border-white/[0.1] bg-black/92 backdrop-blur-2xl space-y-4">
            {!isOnline && (
              <div className="flex items-center gap-2 text-xs text-amber-200">
                <WifiOff size={14} className="shrink-0" />
                Offline — You can save this draft on your device, then reconnect to launch.
              </div>
            )}

            <label className="flex items-start gap-3 text-xs text-white/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={humanPlanApproved}
                onChange={(e) => setHumanPlanApproved(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-white/30 bg-black text-white focus:ring-white/40"
              />
              <span>
                I have reviewed every step, approval checkpoint, and one-time action above and
                approve launching this workflow.
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting !== null || (isOnline && !preflight.valid)}
                onClick={() => void handlePersistWorkflow(false)}
                className="liquid-glass rounded-full min-h-[46px] px-5 text-xs font-medium text-white inline-flex items-center justify-center gap-2 hover:bg-white/[0.08] disabled:opacity-45 cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {submitting === "save" ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                {isOnline ? "Save Draft" : "Save on Device"}
              </button>

              <button
                type="button"
                disabled={
                  submitting !== null || !isOnline || !preflight.valid || !humanPlanApproved
                }
                onClick={() => void handlePersistWorkflow(true)}
                className="bg-white text-black rounded-full min-h-[46px] px-5 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 transition-all cursor-pointer"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {submitting === "launch" ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Play size={14} />
                )}
                Approve Plan & Launch
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function NewWorkflowPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full min-h-screen flex items-center justify-center text-xs text-white/50">
          Loading workflow studio...
        </div>
      }
    >
      <WorkflowBuilderInner />
    </Suspense>
  );
}
