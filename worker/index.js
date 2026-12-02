import { mergeDoc } from "./merge.js";
import { d1Store, handleAuthRequest, requireSession } from "./auth.js";

const MAX_BODY_BYTES = 8 * 1024 * 1024;
/** Every signed-in account shares this one farm document. */
const FARM_CODE = "harbe-farms";
const TABLE_SQL = `CREATE TABLE IF NOT EXISTS farm_docs (
  farm_code TEXT PRIMARY KEY,
  doc TEXT NOT NULL,
  revision INTEGER NOT NULL,
  updated_at TEXT NOT NULL
)`;
const PICKUPS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS box_pickups (
  id TEXT PRIMARY KEY,
  facility_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  submitted_at TEXT NOT NULL,
  picked_up_at TEXT
)`;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function pickupFromRow(row) {
  return {
    id: row.id,
    facilityName: row.facility_name,
    quantity: Number(row.quantity) || 0,
    notes: row.notes || "",
    submittedAt: row.submitted_at,
    status: row.status === "picked-up" ? "picked-up" : "pending",
    pickedUpAt: row.picked_up_at || null,
  };
}

/**
 * Box availability reported by facilities. POST /api/pickups is the one public
 * write in the app; listing and completing pick-ups stay behind a session.
 */
async function handlePickups(request, env, url) {
  await env.DB.prepare(PICKUPS_TABLE_SQL).run();

  if (url.pathname === "/api/pickups/facilities" && request.method === "GET") {
    const names = new Set();
    const row = await env.DB.prepare("SELECT doc FROM farm_docs WHERE farm_code = ?")
      .bind(FARM_CODE)
      .first();
    if (row) {
      try {
        const state = JSON.parse(row.doc)?.state ?? {};
        const candidates = [
          ...(Array.isArray(state.branches) ? state.branches : []),
          ...(Array.isArray(state.poultryLocations) ? state.poultryLocations : []),
        ];
        for (const entry of candidates) {
          if (entry && typeof entry.name === "string" && entry.name.trim()) {
            names.add(entry.name.trim());
          }
        }
      } catch {
        // A malformed document should not block the supplier form.
      }
    }
    const existing = await env.DB.prepare(
      "SELECT DISTINCT facility_name FROM box_pickups WHERE facility_name <> '' LIMIT 200",
    ).all();
    for (const entry of existing.results || []) names.add(entry.facility_name);
    return json({ facilities: [...names].sort() });
  }

  if (url.pathname === "/api/pickups" && request.method === "POST") {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 16 * 1024) return json({ error: "That submission is too large." }, 413);
    let incoming;
    try {
      incoming = await request.json();
    } catch {
      return json({ error: "Pick-up submissions must be JSON." }, 400);
    }
    const facilityName =
      typeof incoming?.facilityName === "string" ? incoming.facilityName.trim().slice(0, 80) : "";
    const quantity = Math.floor(Number(incoming?.quantity));
    const notes = typeof incoming?.notes === "string" ? incoming.notes.trim().slice(0, 500) : "";
    if (!facilityName || !Number.isFinite(quantity) || quantity < 1 || quantity > 100000) {
      return json({ error: "Enter the facility name and how many boxes are ready." }, 400);
    }
    const pickup = {
      id: `pickup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      facilityName,
      quantity,
      notes,
      submittedAt: new Date().toISOString(),
      status: "pending",
      pickedUpAt: null,
    };
    await env.DB.prepare(
      `INSERT INTO box_pickups (id, facility_name, quantity, notes, status, submitted_at, picked_up_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)`,
    )
      .bind(pickup.id, pickup.facilityName, pickup.quantity, pickup.notes, pickup.status, pickup.submittedAt)
      .run();
    return json({ pickup }, 201);
  }

  const store = d1Store(env.DB);
  await store.ensure();
  const session = await requireSession(request, store);
  if (!session) return json({ error: "Sign in to view box pickups." }, 401);

  if (url.pathname === "/api/pickups" && request.method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT id, facility_name, quantity, notes, status, submitted_at, picked_up_at FROM box_pickups ORDER BY submitted_at DESC LIMIT 500",
    ).all();
    return json({ pickups: (rows.results || []).map(pickupFromRow) });
  }

  if (url.pathname === "/api/pickups/complete" && request.method === "POST") {
    let incoming;
    try {
      incoming = await request.json();
    } catch {
      return json({ error: "Pick-up updates must be JSON." }, 400);
    }
    const id = typeof incoming?.id === "string" ? incoming.id : "";
    const pickedUpAt = new Date().toISOString();
    const result = await env.DB.prepare(
      "UPDATE box_pickups SET status = 'picked-up', picked_up_at = ? WHERE id = ? AND status = 'pending'",
    )
      .bind(pickedUpAt, id)
      .run();
    const row = await env.DB.prepare(
      "SELECT id, facility_name, quantity, notes, status, submitted_at, picked_up_at FROM box_pickups WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!row) return json({ error: "That pick-up is no longer on the list." }, 404);
    return json({ pickup: pickupFromRow(row), changed: Boolean(result.meta && result.meta.changes) });
  }

  return json({ error: "Unknown box pick-up route." }, 404);
}

async function handleSync(request, env) {
  if (!env.DB) {
    return json(
      {
        error: "Sync storage is not configured yet.",
        detail: "Attach a D1 database named DB to this site, then deploy again.",
      },
      503,
    );
  }

  await env.DB.prepare(TABLE_SQL).run();

  if (request.method === "GET") {
    const row = await env.DB.prepare("SELECT doc, revision, updated_at FROM farm_docs WHERE farm_code = ?")
      .bind(FARM_CODE)
      .first();
    if (!row) return json({ state: null, tombstones: [], revision: 0, updatedAt: null });
    const doc = JSON.parse(row.doc);
    return json({ ...doc, revision: row.revision, updatedAt: row.updated_at });
  }

  if (request.method !== "POST") {
    return json({ error: "Use GET or POST for /api/sync." }, 405);
  }

  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) return json({ error: "Sync payload is too large." }, 413);

  let incoming;
  try {
    incoming = await request.json();
  } catch {
    return json({ error: "Sync payload must be JSON." }, 400);
  }
  if (!incoming || typeof incoming !== "object" || !incoming.state) {
    return json({ error: "Sync payload is missing the farm state." }, 400);
  }

  const row = await env.DB.prepare("SELECT doc, revision FROM farm_docs WHERE farm_code = ?")
    .bind(FARM_CODE)
    .first();
  const stored = row ? JSON.parse(row.doc) : { state: null, tombstones: [] };
  const merged = mergeDoc(stored, {
    state: incoming.state,
    tombstones: incoming.tombstones,
    revived: incoming.revived,
  });
  const revision = (row ? Number(row.revision) || 0 : 0) + 1;
  const updatedAt = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO farm_docs (farm_code, doc, revision, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(farm_code) DO UPDATE SET
       doc = excluded.doc,
       revision = excluded.revision,
       updated_at = excluded.updated_at`,
  )
    .bind(FARM_CODE, JSON.stringify(merged), revision, updatedAt)
    .run();

  return json({ ...merged, revision, updatedAt });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/auth/")) {
      if (!env.DB) {
        return json(
          {
            error: "Sign-in storage is not configured yet.",
            detail: "Attach a D1 database named DB to this site, then deploy again.",
          },
          503,
        );
      }
      try {
        const store = d1Store(env.DB);
        const response = await handleAuthRequest(request, store, {
          ownerPin: env.MASTER_OWNER_PIN,
          google: { audience: env.GOOGLE_CLIENT_ID },
          mail: { apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM },
          farmName: env.FARM_NAME,
        });
        return response || json({ error: "Unknown account action." }, 404);
      } catch (error) {
        return json(
          {
            error: "The sign-in service failed.",
            detail: String((error && error.message) || error),
          },
          500,
        );
      }
    }

    if (url.pathname === "/api/sync") {
      try {
        if (!env.DB) {
          return json(
            {
              error: "Sync storage is not configured yet.",
              detail: "Attach a D1 database named DB to this site, then deploy again.",
            },
            503,
          );
        }
        const store = d1Store(env.DB);
        await store.ensure();
        const session = await requireSession(request, store);
        if (!session) {
          const hasAdmin = (await store.countAccounts()) > 0;
          return json(
            {
              error: hasAdmin
                ? "Sign in to sync this device."
                : "Create the admin account before syncing.",
              setupRequired: !hasAdmin,
            },
            401,
          );
        }
        return await handleSync(request, env);
      } catch (error) {
        return json(
          {
            error: "Sync failed on the server.",
            detail: String((error && error.message) || error),
          },
          500,
        );
      }
    }

    if (url.pathname.startsWith("/api/pickups")) {
      if (!env.DB) {
        return json(
          {
            error: "Box pick-up storage is not configured yet.",
            detail: "Attach a D1 database named DB to this site, then deploy again.",
          },
          503,
        );
      }
      try {
        return await handlePickups(request, env, url);
      } catch (error) {
        return json(
          {
            error: "The box pick-up service failed.",
            detail: String((error && error.message) || error),
          },
          500,
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};
