import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
// The Worker and the dev server share exactly one merge and auth implementation.
import { mergeDoc } from "./worker/merge.js";
import { handleAuthRequest, requireSession } from "./worker/auth.js";

const SYNC_FILE = resolve(process.cwd(), ".sync-data", "sync.json");
const AUTH_FILE = resolve(process.cwd(), ".sync-data", "auth.json");
const PICKUPS_FILE = resolve(process.cwd(), ".sync-data", "pickups.json");
const MAX_BODY_BYTES = 8 * 1024 * 1024;

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2), "utf8");
}

/**
 * The local stand-in for D1: accounts and sessions in one JSON file next to the
 * local farm copy, so the dev preview can sign in and reset passwords too.
 */
function createFileAuthStore() {
  let queue = Promise.resolve();
  let database = null;

  function serialize(work) {
    const run = queue.then(work, work);
    queue = run.catch(() => undefined);
    return run;
  }

  async function load() {
    if (!database) {
      const stored = await readJson(AUTH_FILE, {});
      database = {
        accounts: stored.accounts && typeof stored.accounts === "object" ? stored.accounts : {},
        sessions: stored.sessions && typeof stored.sessions === "object" ? stored.sessions : {},
        invites: stored.invites && typeof stored.invites === "object" ? stored.invites : {},
        resets: stored.resets && typeof stored.resets === "object" ? stored.resets : {},
      };
    }
    return database;
  }

  async function save() {
    await writeJson(AUTH_FILE, database);
  }

  return {
    ensure() {
      return serialize(async () => {
        await load();
        await save();
      });
    },
    countAccounts() {
      return serialize(async () => Object.keys((await load()).accounts).length);
    },
    getAccount(username) {
      return serialize(async () => (await load()).accounts[username] || null);
    },
    getAccountByEmail(email) {
      return serialize(async () => {
        const wanted = String(email || "").trim().toLowerCase();
        return (
          Object.values((await load()).accounts).find(
            (account) => String(account.email || "").toLowerCase() === wanted,
          ) || null
        );
      });
    },
    getAccountByGoogleSub(sub) {
      return serialize(async () => {
        return (
          Object.values((await load()).accounts).find(
            (account) => account.google_sub && account.google_sub === sub,
          ) || null
        );
      });
    },
    putReset(record) {
      return serialize(async () => {
        const db = await load();
        db.resets[record.email] = record;
        await save();
      });
    },
    getReset(email) {
      return serialize(async () => (await load()).resets[email] || null);
    },
    deleteReset(email) {
      return serialize(async () => {
        const db = await load();
        delete db.resets[email];
        await save();
      });
    },
    putAccount(account) {
      return serialize(async () => {
        const db = await load();
        db.accounts[account.username] = account;
        await save();
      });
    },
    touchLogin(username, at) {
      return serialize(async () => {
        const db = await load();
        if (db.accounts[username]) {
          db.accounts[username].last_login_at = at;
          await save();
        }
      });
    },
    deleteAccount(username) {
      return serialize(async () => {
        const db = await load();
        delete db.accounts[username];
        await save();
      });
    },
    listAccounts() {
      return serialize(async () => Object.values((await load()).accounts));
    },
    putSession(session) {
      return serialize(async () => {
        const db = await load();
        db.sessions[session.tokenHash] = {
          username: session.username,
          created_at: session.createdAt,
          expires_at: session.expiresAt,
        };
        await save();
      });
    },
    getSession(tokenHash) {
      return serialize(async () => (await load()).sessions[tokenHash] || null);
    },
    deleteSession(tokenHash) {
      return serialize(async () => {
        const db = await load();
        delete db.sessions[tokenHash];
        await save();
      });
    },
    deleteUserSessions(username) {
      return serialize(async () => {
        const db = await load();
        for (const [key, session] of Object.entries(db.sessions)) {
          if (session.username === username) delete db.sessions[key];
        }
        await save();
      });
    },
    listInvites() {
      return serialize(async () => Object.values((await load()).invites));
    },
    getInvite(code) {
      return serialize(async () => (await load()).invites[code] || null);
    },
    putInvite(invite) {
      return serialize(async () => {
        const db = await load();
        db.invites[invite.code] = invite;
        await save();
      });
    },
    claimInvite(code, username, at) {
      return serialize(async () => {
        const db = await load();
        const invite = db.invites[code];
        if (!invite || invite.status !== "pending") return false;
        db.invites[code] = {
          ...invite,
          status: "claimed",
          claimed_at: at,
          claimed_username: username,
        };
        await save();
        return true;
      });
    },
  };
}

async function readRawBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY_BYTES) {
      const error = new Error("That request is too large.");
      error.status = 413;
      throw error;
    }
  }
  return raw;
}

/**
 * Local stand-in for the deployed API, backed by workspace files, so sign-in and
 * the Sync button can be exercised in `npm run dev` without cloud credentials.
 */
export function localSyncPlugin() {
  let queue = Promise.resolve();
  const authStore = createFileAuthStore();

  function serialize(work) {
    const run = queue.then(work, work);
    queue = run.catch(() => undefined);
    return run;
  }

  return {
    name: "harbe-local-sync",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith("/api/")) return next();
        const url = new URL(req.url, "http://localhost");
        const method = (req.method || "GET").toUpperCase();

        const send = (status, body) => {
          res.statusCode = status;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.setHeader("cache-control", "no-store");
          res.end(JSON.stringify(body));
        };

        void serialize(async () => {
          const raw =
            method === "GET" || method === "HEAD" ? undefined : await readRawBody(req);
          const request = new Request(`http://localhost${req.url}`, {
            method,
            headers: {
              "content-type": req.headers["content-type"] || "application/json",
              authorization: req.headers.authorization || "",
            },
            body: raw,
          });

          const authResponse = await handleAuthRequest(request, authStore, {
            // Same owner PIN the app checks for Pro; the dev server reads it from
            // the environment so a real secret never has to be written down.
            ownerPin: process.env.MASTER_OWNER_PIN || process.env.VITE_MASTER_OWNER_PIN,
            google: {
              audience: process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID,
            },
            mail: { apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM },
            // Local only: no provider, so a reset code may be shown for testing.
            devMode: true,
          });
          if (authResponse) {
            res.statusCode = authResponse.status;
            authResponse.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(await authResponse.text());
            return;
          }

          if (url.pathname.startsWith("/api/pickups")) {
            const stored = await readJson(PICKUPS_FILE, { pickups: [] });
            const pickups = Array.isArray(stored.pickups) ? stored.pickups : [];

            // Saved facility names: branches and poultry locations, plus names
            // suppliers have already used. No financial data leaves this route.
            if (url.pathname === "/api/pickups/facilities" && method === "GET") {
              const syncDatabase = await readJson(SYNC_FILE, {});
              const state = syncDatabase["harbe-farms"]?.doc?.state ?? {};
              const names = new Set();
              const candidates = [
                ...(Array.isArray(state.branches) ? state.branches : []),
                ...(Array.isArray(state.poultryLocations) ? state.poultryLocations : []),
              ];
              for (const entry of candidates) {
                if (entry && typeof entry.name === "string" && entry.name.trim()) {
                  names.add(entry.name.trim());
                }
              }
              for (const pickup of pickups) {
                if (typeof pickup.facilityName === "string" && pickup.facilityName) {
                  names.add(pickup.facilityName);
                }
              }
              return send(200, { facilities: [...names].sort() });
            }

            if (url.pathname === "/api/pickups" && method === "POST") {
              let payload;
              try {
                payload = raw ? JSON.parse(raw) : null;
              } catch {
                return send(400, { error: "Pick-up submissions must be JSON." });
              }
              const facilityName =
                typeof payload?.facilityName === "string"
                  ? payload.facilityName.trim().slice(0, 80)
                  : "";
              const quantity = Math.floor(Number(payload?.quantity));
              const notes =
                typeof payload?.notes === "string" ? payload.notes.trim().slice(0, 500) : "";
              if (!facilityName || !Number.isFinite(quantity) || quantity < 1 || quantity > 100000) {
                return send(400, {
                  error: "Enter the facility name and how many boxes are ready.",
                });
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
              pickups.unshift(pickup);
              await writeJson(PICKUPS_FILE, { pickups });
              return send(201, { pickup });
            }

            const pickupSession = await requireSession(request, authStore);
            if (!pickupSession) return send(401, { error: "Sign in to view box pickups." });

            if (url.pathname === "/api/pickups" && method === "GET") {
              return send(200, { pickups });
            }

            if (url.pathname === "/api/pickups/complete" && method === "POST") {
              let payload;
              try {
                payload = raw ? JSON.parse(raw) : null;
              } catch {
                return send(400, { error: "Pick-up updates must be JSON." });
              }
              const id = typeof payload?.id === "string" ? payload.id : "";
              const pickup = pickups.find((entry) => entry.id === id);
              if (!pickup) return send(404, { error: "That pick-up is no longer on the list." });
              pickup.status = "picked-up";
              pickup.pickedUpAt = new Date().toISOString();
              await writeJson(PICKUPS_FILE, { pickups });
              return send(200, { pickup });
            }

            return send(404, { error: "Unknown box pick-up route." });
          }

          if (url.pathname !== "/api/sync") {
            return send(404, { error: "Unknown API route." });
          }

          const session = await requireSession(request, authStore);
          if (!session) {
            const hasAdmin = (await authStore.countAccounts()) > 0;
            return send(401, {
              error: hasAdmin
                ? "Sign in to sync this device."
                : "Create the admin account before syncing.",
              setupRequired: !hasAdmin,
            });
          }

          const database = await readJson(SYNC_FILE, {});
          const entry = database["harbe-farms"];

          if (method === "GET") {
            if (!entry) {
              return send(200, { state: null, tombstones: [], revision: 0, updatedAt: null });
            }
            return send(200, {
              ...entry.doc,
              revision: entry.revision,
              updatedAt: entry.updatedAt,
            });
          }
          if (method !== "POST") return send(405, { error: "Use GET or POST for /api/sync." });

          let incoming;
          try {
            incoming = raw ? JSON.parse(raw) : null;
          } catch {
            return send(400, { error: "Sync payload must be JSON." });
          }
          if (!incoming || !incoming.state) {
            return send(400, { error: "Sync payload is missing the farm state." });
          }

          const doc = mergeDoc(entry?.doc, {
            state: incoming.state,
            tombstones: incoming.tombstones,
            revived: incoming.revived,
          });
          const revision = (entry?.revision ?? 0) + 1;
          const updatedAt = new Date().toISOString();
          database["harbe-farms"] = { doc, revision, updatedAt };
          await writeJson(SYNC_FILE, database);
          return send(200, { ...doc, revision, updatedAt });
        }).catch((error) => {
          send(error && error.status ? error.status : 500, {
            error: "The local API failed.",
            detail: String(error),
          });
        });
      });
    },
  };
}
