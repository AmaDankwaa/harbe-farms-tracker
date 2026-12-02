import { authToken } from "./auth";
import { normalizeState, type StoredState } from "./storage";

/**
 * Offline-first sync settings and transport.
 *
 * Records are always written to this device immediately. The Sync button then
 * posts the whole farm document; the server merges it with what it already has
 * (union by id + a shared tombstone list) and returns the combined document.
 */

const SETTINGS_KEY = "crop-tracker.sync.v1";
export const SYNC_ENDPOINT = "/api/sync";

export type SyncSettings = {
  farmCode: string;
  deviceId: string;
  lastSyncedAt: string | null;
  revision: number;
  /** Ids removed on any device, so they are not restored by another sync. */
  tombstones: string[];
  /** Ids the admin restored with Undo, sent once so the server revives them. */
  revived: string[];
};

export type SyncResult = {
  state: StoredState;
  tombstones: string[];
  revision: number;
  syncedAt: string;
};

function randomDeviceId(): string {
  return `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadSyncSettings(): SyncSettings {
  const fallback: SyncSettings = {
    farmCode: "harbe-farms",
    deviceId: randomDeviceId(),
    lastSyncedAt: null,
    revision: 0,
    tombstones: [],
    revived: [],
  };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<SyncSettings>;
    return {
      farmCode:
        typeof parsed.farmCode === "string" && parsed.farmCode.trim()
          ? parsed.farmCode.trim().toLowerCase()
          : fallback.farmCode,
      deviceId:
        typeof parsed.deviceId === "string" && parsed.deviceId
          ? parsed.deviceId
          : fallback.deviceId,
      lastSyncedAt: typeof parsed.lastSyncedAt === "string" ? parsed.lastSyncedAt : null,
      revision: typeof parsed.revision === "number" ? parsed.revision : 0,
      tombstones: Array.isArray(parsed.tombstones)
        ? parsed.tombstones.filter((id): id is string => typeof id === "string")
        : [],
      revived: Array.isArray(parsed.revived)
        ? parsed.revived.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return fallback;
  }
}

export function saveSyncSettings(patch: Partial<SyncSettings>): SyncSettings {
  const next = { ...loadSyncSettings(), ...patch };
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Private mode can block storage; sync still works for this session.
  }
  return next;
}

/** Remember ids removed here so another device's sync cannot bring them back. */
export function recordDeletedIds(ids: (string | null | undefined)[]): void {
  const clean = ids.filter((id): id is string => typeof id === "string" && Boolean(id));
  if (clean.length === 0) return;
  const settings = loadSyncSettings();
  saveSyncSettings({ tombstones: [...new Set([...settings.tombstones, ...clean])] });
}

/** Undo brings ids back: drop their tombstones locally and send a revival once. */
export function recordRevivedIds(ids: (string | null | undefined)[]): void {
  const clean = ids.filter((id): id is string => typeof id === "string" && Boolean(id));
  if (clean.length === 0) return;
  const settings = loadSyncSettings();
  const revived = new Set([...settings.revived, ...clean]);
  saveSyncSettings({
    revived: [...revived],
    tombstones: settings.tombstones.filter((id) => !revived.has(id)),
  });
}

/** Push this device's records, merge with the team's, and return everything. */
export async function pushAndPull(state: StoredState): Promise<SyncResult> {
  const settings = loadSyncSettings();
  const token = authToken();
  if (!token) throw new Error("Sign in before syncing this device.");
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(SYNC_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          deviceId: settings.deviceId,
          revision: settings.revision,
          state,
          tombstones: settings.tombstones,
          revived: settings.revived,
        }),
        signal: controller.signal,
        cache: "no-store",
    });
    const payload = (await response.json().catch(() => null)) as
      | { state?: unknown; tombstones?: unknown; revision?: unknown; updatedAt?: unknown; error?: string; detail?: string }
      | null;
    if (!response.ok) {
      const detail = payload?.detail ? ` ${payload.detail}` : "";
      if (response.status === 401) {
        throw new Error("Your sign-in has expired. Sign out and back in, then sync again.");
      }
      throw new Error(`${payload?.error ?? `Sync failed (${response.status}).`}${detail}`);
    }
    if (!payload || !payload.state) throw new Error("The sync server returned no farm data.");

    const tombstones = Array.isArray(payload.tombstones)
      ? payload.tombstones.filter((id): id is string => typeof id === "string")
      : settings.tombstones;
    const revision = typeof payload.revision === "number" ? payload.revision : settings.revision + 1;
    const syncedAt =
      typeof payload.updatedAt === "string" ? payload.updatedAt : new Date().toISOString();
    const merged = normalizeState(payload.state);

    saveSyncSettings({ lastSyncedAt: syncedAt, revision, tombstones, revived: [] });
    return { state: merged, tombstones, revision, syncedAt };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("Sync timed out. Check the connection and try again.");
    }
    throw error instanceof Error ? error : new Error("Sync failed.");
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Read-only pull of the team's shared document. Used when a device opens the
 * app: staff and every farm pick up Pro, the marketplace listings and the rest
 * of the workspace without having to edit something or press Sync first.
 */
export async function pullFarmState(): Promise<{
  state: StoredState;
  revision: number;
  syncedAt: string;
} | null> {
  const token = authToken();
  if (!token) return null;
  const settings = loadSyncSettings();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(SYNC_ENDPOINT, {
      method: "GET",
      headers: { authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
    });
    const payload = (await response.json().catch(() => null)) as
      | { state?: unknown; revision?: unknown; updatedAt?: unknown; error?: string }
      | null;
    if (!response.ok) {
      throw new Error(payload?.error ?? `Could not load the shared farm (${response.status}).`);
    }
    if (!payload || !payload.state) return null;
    const revision =
      typeof payload.revision === "number" ? payload.revision : settings.revision;
    const syncedAt =
      typeof payload.updatedAt === "string" ? payload.updatedAt : new Date().toISOString();
    const state = normalizeState(payload.state);
    saveSyncSettings({ lastSyncedAt: syncedAt, revision });
    return { state, revision, syncedAt };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("Loading the shared farm timed out.");
    }
    throw error instanceof Error ? error : new Error("Could not load the shared farm.");
  } finally {
    window.clearTimeout(timeout);
  }
}

export function formatSyncTime(value: string | null): string {
  if (!value) return "Never synced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never synced";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
