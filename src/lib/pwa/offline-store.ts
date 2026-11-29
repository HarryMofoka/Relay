"use client";

import type { DependencyDraft, TaskDraft } from "@/lib/engine/types";

/**
 * RELAY Workspace-Scoped IndexedDB Offline Store (PWA_ARCHITECTURE.md Sec 5 & 6).
 * Strictly stores ONLY non-sensitive workflow summaries and local unconfirmed drafts.
 * NEVER stores credentials, access tokens, or secret payloads.
 * Closes every IDBDatabase handle immediately after transactions so logout / clear
 * never deadlocks with `onblocked`.
 */

const DB_NAME = "relay_pwa_local_v1";
const DB_VERSION = 1;
const STORE_SUMMARIES = "workflow_summaries";
const STORE_DRAFTS = "local_drafts";

const openHandles = new Set<IDBDatabase>();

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
  mode?: "AI_ASSISTED" | "MANUAL";
  tasks?: TaskDraft[];
  dependencies?: DependencyDraft[];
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
      req.onsuccess = () => {
        const db = req.result;
        openHandles.add(db);
        // Close gracefully if another tab requests database deletion
        db.onversionchange = () => {
          db.close();
          openHandles.delete(db);
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function closeDb(db: IDBDatabase) {
  try {
    db.close();
  } catch {
    // ignore
  }
  openHandles.delete(db);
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
      tx.oncomplete = () => {
        closeDb(db);
        resolve(true);
      };
      tx.onerror = () => {
        closeDb(db);
        resolve(false);
      };
      tx.onabort = () => {
        closeDb(db);
        resolve(false);
      };
    } catch {
      closeDb(db);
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
      req.onsuccess = () => {
        const rows = (req.result as CachedWorkflowSummary[]) ?? [];
        closeDb(db);
        resolve(rows);
      };
      req.onerror = () => {
        closeDb(db);
        resolve([]);
      };
    } catch {
      closeDb(db);
      resolve([]);
    }
  });
}

export async function saveLocalWorkflowDraft(
  draft: Omit<LocalWorkflowDraft, "saved_at" | "sync_status">
): Promise<boolean> {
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
      tx.oncomplete = () => {
        closeDb(db);
        resolve(true);
      };
      tx.onerror = () => {
        closeDb(db);
        resolve(false);
      };
      tx.onabort = () => {
        closeDb(db);
        resolve(false);
      };
    } catch {
      closeDb(db);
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
      req.onsuccess = () => {
        const rows = (req.result as LocalWorkflowDraft[]) ?? [];
        closeDb(db);
        resolve(rows);
      };
      req.onerror = () => {
        closeDb(db);
        resolve([]);
      };
    } catch {
      closeDb(db);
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
      tx.oncomplete = () => {
        closeDb(db);
        resolve();
      };
      tx.onerror = () => {
        closeDb(db);
        resolve();
      };
    } catch {
      closeDb(db);
      resolve();
    }
  });
}

/**
 * Mandatory logout & shared-device hygiene (PWA_ARCHITECTURE.md Sec 8).
 * Explicitly clears object stores and closes all open IDB handles before deleting
 * the database so `onblocked` never leaves stale workspace data behind.
 */
export async function clearAllRelayLocalData(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if ("indexedDB" in window) {
      // First clear stores directly if DB is openable (guarantees purge even if another tab holds a lock)
      const db = await openRelayDb();
      if (db) {
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction([STORE_SUMMARIES, STORE_DRAFTS], "readwrite");
            tx.objectStore(STORE_SUMMARIES).clear();
            tx.objectStore(STORE_DRAFTS).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          } catch {
            resolve();
          }
        });
        closeDb(db);
      }

      // Close any remaining tracked handles in this tab before deleting database
      for (const h of Array.from(openHandles)) {
        closeDb(h);
      }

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
