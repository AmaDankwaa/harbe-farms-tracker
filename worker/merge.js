/**
 * Merge two farm documents without losing entries captured offline.
 *
 * Field logs are append-only in practice, so they are unioned by id. When the
 * same id exists on both sides the most recently stamped copy wins (or the
 * incoming one when the stamps match). Deletions travel as a shared tombstone
 * list so a removed entry does not reappear from another device.
 */

const ARRAY_KEYS = [
  "crops",
  "branches",
  "plastics",
  "collections",
  "discards",
  "sales",
  "expenses",
  "staff",
  "payslips",
  "bonuses",
  "investments",
  "assets",
  "opsLogs",
  "orders",
  "poultrySales",
  "poultryLogs",
  "poultryExpenses",
  "poultryCapital",
  "poultryBirdSales",
  "poultryBatches",
  "poultryLocations",
  "hatcheryBatches",
  "fishHatcheryBatches",
  "fishGrowoutBatches",
  "fishSales",
  "fishExpenses",
  "customTasks",
  "marketListings",
];

const ASSET_ENTRY_KEYS = ["salesEntries", "creditRepayments", "loanTopUps", "payouts"];

function stampOf(item) {
  if (!item || typeof item !== "object") return "";
  for (const key of ["updatedAt", "loggedAt", "paidAt", "recordedAt", "at", "createdAt"]) {
    if (typeof item[key] === "string" && item[key]) return item[key];
  }
  return "";
}

/** Prefer the newer copy; ties go to the incoming copy (last sync wins). */
function pick(base, incoming) {
  if (!base) return incoming;
  if (!incoming) return base;
  return stampOf(incoming) >= stampOf(base) ? incoming : base;
}

function unionById(base, incoming) {
  const out = new Map();
  for (const item of Array.isArray(base) ? base : []) {
    if (item && typeof item === "object" && item.id) out.set(item.id, item);
  }
  for (const item of Array.isArray(incoming) ? incoming : []) {
    if (!item || typeof item !== "object" || !item.id) continue;
    const existing = out.get(item.id);
    out.set(item.id, existing ? pick(existing, item) : item);
  }
  return [...out.values()];
}

function unique(values) {
  return [...new Set(values.filter((value) => value !== undefined && value !== null))];
}

function number(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function mergeAssets(base, incoming) {
  const out = new Map();
  for (const asset of [...base, ...incoming]) {
    if (!asset || typeof asset !== "object" || !asset.id) continue;
    const existing = out.get(asset.id);
    if (!existing) {
      out.set(asset.id, asset);
      continue;
    }
    const merged = { ...existing, ...asset };
    for (const key of ASSET_ENTRY_KEYS) {
      merged[key] = unionById(existing[key], asset[key]);
    }
    out.set(asset.id, merged);
  }
  return [...out.values()];
}

function mergeRecords(base, incoming) {
  const records = { ...(base || {}) };
  for (const [cropId, record] of Object.entries(incoming || {})) {
    if (!record || typeof record !== "object") continue;
    const before = records[cropId];
    if (!before) {
      records[cropId] = record;
      continue;
    }
    records[cropId] = {
      ...before,
      ...record,
      boxProtectorsInstalled: Math.max(
        number(before.boxProtectorsInstalled),
        number(record.boxProtectorsInstalled),
      ),
      plantingEntries: unionById(before.plantingEntries, record.plantingEntries).sort((a, b) =>
        String(a.datePlanted || "").localeCompare(String(b.datePlanted || "")),
      ),
      lossEntries: unionById(before.lossEntries, record.lossEntries),
    };
  }
  return records;
}

/**
 * A device that has never been set up sends blank farm details. Keep the
 * workspace's real name, contact and logo instead of letting those blanks
 * overwrite the team's copy on the first sync.
 */
function mergeFarm(base, incoming) {
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(incoming || {})) {
    if (value === undefined || value === null) continue;
    const existing = out[key];
    if (
      typeof value === "string" &&
      !value.trim() &&
      typeof existing === "string" &&
      existing.trim()
    ) {
      continue;
    }
    out[key] = value;
  }
  return out;
}

function mergeTargets(base, incoming) {
  const before = base || {};
  const after = incoming || {};
  const targets = { ...before, ...after };
  if (!targets.config && before.config) targets.config = before.config;
  targets.teamCheckIns = unionById(before.teamCheckIns, after.teamCheckIns);
  targets.doneTasks = unique([...(before.doneTasks || []), ...(after.doneTasks || [])]);
  targets.doneMilestones = unique([
    ...(before.doneMilestones || []),
    ...(after.doneMilestones || []),
  ]);
  targets.dismissed = unique([...(before.dismissed || []), ...(after.dismissed || [])]);
  return targets;
}

export function mergeState(base, incoming) {
  const source = base || {};
  const state = { ...source };
  for (const [key, value] of Object.entries(incoming || {})) {
    if (value !== undefined) state[key] = value;
  }

  for (const key of ARRAY_KEYS) {
    const left = Array.isArray(source[key]) ? source[key] : [];
    const right = Array.isArray(incoming && incoming[key]) ? incoming[key] : [];
    state[key] = key === "assets" ? mergeAssets(left, right) : unionById(left, right);
  }

  if (source.records || (incoming && incoming.records)) {
    state.records = mergeRecords(source.records, incoming && incoming.records);
  }
  if (source.targets || (incoming && incoming.targets)) {
    state.targets = mergeTargets(source.targets, incoming && incoming.targets);
  }
  if (Array.isArray(source.expenseCategories) || Array.isArray(incoming && incoming.expenseCategories)) {
    state.expenseCategories = unique([
      ...(source.expenseCategories || []),
      ...((incoming && incoming.expenseCategories) || []),
    ]);
  }
  if (
    Array.isArray(source.poultryExpenseItems) ||
    Array.isArray(incoming && incoming.poultryExpenseItems)
  ) {
    state.poultryExpenseItems = unique([
      ...(source.poultryExpenseItems || []),
      ...((incoming && incoming.poultryExpenseItems) || []),
    ]);
  }
  for (const key of ["poultryTaskChecks"]) {
    if (Array.isArray(source[key]) || Array.isArray(incoming && incoming[key])) {
      state[key] = unique([
        ...(source[key] || []),
        ...((incoming && incoming[key]) || []),
      ]);
    }
  }
  if (source.poultryFlock || (incoming && incoming.poultryFlock)) {
    state.poultryFlock = {
      ...(source.poultryFlock || {}),
      ...((incoming && incoming.poultryFlock) || {}),
    };
  }
  state.nextReceiptNumber = Math.max(
    number(source.nextReceiptNumber),
    number(incoming && incoming.nextReceiptNumber),
  );
  if (source.farm || (incoming && incoming.farm)) {
    state.farm = mergeFarm(source.farm, incoming && incoming.farm);
  }
  // Pro is granted to the whole workspace and shared: once any device unlocked
  // it (master exemption, Master PIN or purchase) a free device that syncs
  // later can never downgrade the team back to the free tier.
  state.isProFarm = source.isProFarm === true || (incoming && incoming.isProFarm === true);
  state.masterFarm = source.masterFarm === true || (incoming && incoming.masterFarm === true);
  if (state.isProFarm || state.masterFarm) {
    state.proUnlockedAt =
      (incoming && incoming.proUnlockedAt) || source.proUnlockedAt || new Date().toISOString();
  }
  return state;
}

/** Removed ids are hidden from every device, including nested log entries. */
export function applyTombstones(state, tombstones) {
  const dead = new Set(Array.isArray(tombstones) ? tombstones : []);
  if (dead.size === 0) return state;
  const next = { ...state };
  for (const key of ARRAY_KEYS) {
    if (Array.isArray(next[key])) {
      next[key] = next[key].filter((item) => !item || !dead.has(item.id));
    }
  }
  if (next.records && typeof next.records === "object") {
    const records = {};
    for (const [cropId, record] of Object.entries(next.records)) {
      if (dead.has(cropId) || !record || typeof record !== "object") continue;
      records[cropId] = {
        ...record,
        plantingEntries: (record.plantingEntries || []).filter((item) => !dead.has(item.id)),
        lossEntries: (record.lossEntries || []).filter((item) => !dead.has(item.id)),
      };
    }
    next.records = records;
  }
  if (Array.isArray(next.assets)) {
    next.assets = next.assets.map((asset) => {
      const copy = { ...asset };
      for (const key of ASSET_ENTRY_KEYS) {
        copy[key] = (asset[key] || []).filter((item) => !dead.has(item.id));
      }
      copy.repayments = (asset.repayments || []).filter((item) => !dead.has(item.id));
      return copy;
    });
  }
  if (next.targets && typeof next.targets === "object") {
    next.targets = {
      ...next.targets,
      teamCheckIns: (next.targets.teamCheckIns || []).filter((item) => !dead.has(item.id)),
    };
  }
  return next;
}

/** Merge a stored document with an incoming one and return the shared document. */
export function mergeDoc(storedDoc, incomingDoc) {
  const stored = storedDoc && typeof storedDoc === "object" ? storedDoc : {};
  const incoming = incomingDoc && typeof incomingDoc === "object" ? incomingDoc : {};
  // Undo sends the restored ids once; their tombstones are cleared everywhere
  // so the records survive the next merge instead of disappearing again.
  const revived = new Set(
    Array.isArray(incoming.revived) ? incoming.revived : [],
  );
  const tombstones = unique([
    ...(Array.isArray(stored.tombstones) ? stored.tombstones : []),
    ...(Array.isArray(incoming.tombstones) ? incoming.tombstones : []),
  ]).filter((id) => !revived.has(id));
  const merged = mergeState(stored.state, incoming.state);
  return { state: applyTombstones(merged, tombstones), tombstones };
}
