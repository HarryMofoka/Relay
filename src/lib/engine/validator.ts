import crypto from "crypto";
import type { DependencyDraft, TaskDraft, ValidationIssue, ValidationReport } from "./types";

export const MVP_MAX_TASKS_PER_WORKFLOW = 200;

/**
 * Deterministic pre-flight workflow validator (WORKFLOW_ENGINE.md Section 4).
 * Runs iterative Kahn's topological sort O(V + E) to mathematically prove acyclicity,
 * checks referential integrity, detects unresolved capabilities, groups tasks into
 * topological stages (for both Graph Canvas and Mobile StageTimelineList), and computes
 * a deterministic canonical SHA-256 manifest digest.
 */
export function validateWorkflowDefinition(params: {
  name: string;
  objective: string;
  tasks: TaskDraft[];
  dependencies: DependencyDraft[];
  knownCapabilities?: Set<string>;
}): ValidationReport {
  const issues: ValidationIssue[] = [];
  const { tasks, dependencies, knownCapabilities } = params;

  if (tasks.length === 0) {
    issues.push({
      code: "EMPTY_WORKFLOW",
      message: "Workflow must define at least one task before validation.",
    });
  }

  if (tasks.length > MVP_MAX_TASKS_PER_WORKFLOW) {
    issues.push({
      code: "MAX_TASKS_EXCEEDED",
      message: `Workflow exceeds the safety limit of ${MVP_MAX_TASKS_PER_WORKFLOW} tasks.`,
    });
  }

  const taskMap = new Map<string, TaskDraft>();
  const duplicateKeys = new Set<string>();

  for (const task of tasks) {
    if (taskMap.has(task.taskKey)) {
      duplicateKeys.add(task.taskKey);
    } else {
      taskMap.set(task.taskKey, task);
    }

    if (!task.capabilitySlug || task.capabilitySlug.startsWith("UNRESOLVED:")) {
      issues.push({
        code: "UNRESOLVED_CAPABILITY",
        message: `Task "${task.taskKey}" references an unresolved capability.`,
        taskKeys: [task.taskKey],
      });
    } else if (knownCapabilities && !knownCapabilities.has(task.capabilitySlug)) {
      issues.push({
        code: "UNRESOLVED_CAPABILITY",
        message: `Capability "${task.capabilitySlug}" is not registered or authorized in this workspace.`,
        taskKeys: [task.taskKey],
      });
    }

    if (task.leaseDurationSec !== undefined && (task.leaseDurationSec < 10 || task.leaseDurationSec > 3600)) {
      issues.push({
        code: "INVALID_LEASE_DURATION",
        message: `Task "${task.taskKey}" lease duration must be between 10 and 3600 seconds.`,
        taskKeys: [task.taskKey],
      });
    }
  }

  if (duplicateKeys.size > 0) {
    issues.push({
      code: "DUPLICATE_TASK_KEY",
      message: `Duplicate task keys detected: ${Array.from(duplicateKeys).join(", ")}.`,
      taskKeys: Array.from(duplicateKeys),
    });
  }

  // Build adjacency and in-degree maps for iterative Kahn's sort O(V + E)
  const adjacency = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const key of taskMap.keys()) {
    adjacency.set(key, []);
    inDegree.set(key, 0);
  }

  const seenEdges = new Set<string>();

  for (const dep of dependencies) {
    if (dep.upstreamTaskKey === dep.downstreamTaskKey) {
      issues.push({
        code: "SELF_DEPENDENCY",
        message: `Task "${dep.upstreamTaskKey}" cannot depend on itself.`,
        taskKeys: [dep.upstreamTaskKey],
      });
      continue;
    }

    if (!taskMap.has(dep.upstreamTaskKey) || !taskMap.has(dep.downstreamTaskKey)) {
      issues.push({
        code: "MISSING_DEPENDENCY_ENDPOINT",
        message: `Dependency "${dep.upstreamTaskKey} -> ${dep.downstreamTaskKey}" references a missing task.`,
        taskKeys: [dep.upstreamTaskKey, dep.downstreamTaskKey],
      });
      continue;
    }

    const edgeKey = `${dep.upstreamTaskKey}->${dep.downstreamTaskKey}`;
    if (seenEdges.has(edgeKey)) continue;
    seenEdges.add(edgeKey);

    adjacency.get(dep.upstreamTaskKey)!.push(dep.downstreamTaskKey);
    inDegree.set(dep.downstreamTaskKey, (inDegree.get(dep.downstreamTaskKey) ?? 0) + 1);
  }

  // Iterative Kahn's algorithm computing exact topological stages (BFS depth layers)
  const topologicalOrder: string[] = [];
  const stages: string[][] = [];
  let currentStage = Array.from(inDegree.entries())
    .filter(([, deg]) => deg === 0)
    .map(([key]) => key)
    .sort();

  while (currentStage.length > 0) {
    stages.push(currentStage);
    const nextStage: string[] = [];

    for (const node of currentStage) {
      topologicalOrder.push(node);
      for (const neighbor of adjacency.get(node) ?? []) {
        const nextDeg = (inDegree.get(neighbor) ?? 1) - 1;
        inDegree.set(neighbor, nextDeg);
        if (nextDeg === 0) {
          nextStage.push(neighbor);
        }
      }
    }

    currentStage = nextStage.sort();
  }

  if (topologicalOrder.length < taskMap.size) {
    const cyclicKeys = Array.from(inDegree.entries())
      .filter(([, deg]) => deg > 0)
      .map(([key]) => key)
      .sort();

    issues.push({
      code: "WORKFLOW_CYCLE_DETECTED",
      message: `Workflow dependency graph contains a cycle involving: ${cyclicKeys.join(" -> ")}.`,
      taskKeys: cyclicKeys,
    });
  }

  // Canonical SHA-256 manifest digest (sorted deterministically)
  const canonicalManifest = JSON.stringify({
    name: params.name.trim(),
    objective: params.objective.trim(),
    tasks: [...tasks]
      .sort((a, b) => a.taskKey.localeCompare(b.taskKey))
      .map((t) => ({
        taskKey: t.taskKey,
        capabilitySlug: t.capabilitySlug,
        executorType: t.executorType,
        sideEffectClass: t.sideEffectClass,
      })),
    dependencies: [...dependencies]
      .map((d) => `${d.upstreamTaskKey}->${d.downstreamTaskKey}`)
      .sort(),
  });

  const manifestSha256 = crypto.createHash("sha256").update(canonicalManifest, "utf8").digest("hex");

  return {
    valid: issues.length === 0,
    issues,
    topologicalOrder,
    stages,
    manifestSha256,
    riskSummary: {
      nonIdempotentTasks: tasks
        .filter((t) => t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL")
        .map((t) => t.taskKey),
      humanApprovalTasks: tasks
        .filter((t) => t.executorType === "HUMAN" || t.verificationRequirements?.requireHumanApproval)
        .map((t) => t.taskKey),
      aiAgentTasks: tasks.filter((t) => t.executorType === "AI_AGENT").map((t) => t.taskKey),
    },
  };
}
