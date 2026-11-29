"use client";

/**
 * RELAY Workspace-Scoped IndexedDB Offline Store (PWA_ARCHITECTURE.md Sec 5 & 6).
 * Strictly stores ONLY non-sensitive workflow summaries and local unconfirmed drafts.
 * NEVER stores credentials, access tokens, or secret payloads.
 * Gracefully catches Safari/iOS QuotaExceededError and purges completely on logout.
 */

const DB_NAME = "relay_pwa_local_v1";
const DB_VERSION = 1;
const STORE_SUMMARIES = "workflow_summaries";
const STORE_DRAFTS = "local_drafts";

export interface CachedWorkflowSummary {
  workflow_id: string;
  workspace_id: string;
  name: string;
  status: string;
  task_count: number;
  completed_task_count: number;
  active_step_title: string | null;
  synced_at: string;
}

export interface LocalWorkflowDraft {
  local_draft_id: string;
  workspace_id: string;
  name: string;
  objective: string;
  saved_at: string;
  sync_status: "LOCAL_ONLY";
}

function openRelayDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SUMMARIES)) {
          const s = db.createObjectStore(STORE_SUMMARIES, { keyPath: "workflow_id" });
          s.createIndex("by_workspace", "workspace_id", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          const d = db.createObjectStore(STORE_DRAFTS, { keyPath: "local_draft_id" });
          d.createIndex("by_workspace", "workspace_id", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function cacheWorkflowSummaries(
  workspaceId: string,
  summaries: Omit<CachedWorkflowSummary, "synced_at">[]
): Promise<boolean> {
  const db = await openRelayDb();
  if (!db) return false;
  const now = new Date().toISOString();

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SUMMARIES, "readwrite");
      const store = tx.objectStore(STORE_SUMMARIES);
      for (const item of summaries) {
        store.put({ ...item, workspace_id: workspaceId, synced_at: now });
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function readCachedWorkflowSummaries(
  workspaceId?: string
): Promise<CachedWorkflowSummary[]> {
  const db = await openRelayDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SUMMARIES, "readonly");
      const store = tx.objectStore(STORE_SUMMARIES);
      const req = workspaceId
        ? store.index("by_workspace").getAll(workspaceId)
        : store.getAll();
      req.onsuccess = () => resolve((req.result as CachedWorkflowSummary[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveLocalWorkflowDraft(draft: Omit<LocalWorkflowDraft, "saved_at" | "sync_status">): Promise<boolean> {
  const db = await openRelayDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readwrite");
      tx.objectStore(STORE_DRAFTS).put({
        ...draft,
        saved_at: new Date().toISOString(),
        sync_status: "LOCAL_ONLY",
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function listLocalWorkflowDrafts(workspaceId?: string): Promise<LocalWorkflowDraft[]> {
  const db = await openRelayDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readonly");
      const store = tx.objectStore(STORE_DRAFTS);
      const req = workspaceId ? store.index("by_workspace").getAll(workspaceId) : store.getAll();
      req.onsuccess = () => resolve((req.result as LocalWorkflowDraft[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteLocalWorkflowDraft(localDraftId: string): Promise<void> {
  const db = await openRelayDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readwrite");
      tx.objectStore(STORE_DRAFTS).delete(localDraftId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Mandatory logout & shared-device hygiene (PWA_ARCHITECTURE.md Sec 8).
 */
export async function clearAllRelayLocalData(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if ("indexedDB" in window) {
      await new Promise<void>((resolve) => {
        const req = window.indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    }
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "PURGE_USER_CACHE" });
    }
  } catch {
    // Non-fatal cleanup fallback
  }
}
