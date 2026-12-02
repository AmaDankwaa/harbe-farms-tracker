/**
 * Accounts, password hashing and sessions for Harbe Farms.
 *
 * The same handlers run in the deployed Worker (D1) and in the local Vite dev
 * server (a JSON file), so signing in, password resets and sync protection
 * behave the same in both places. Only Web Crypto is used, so there is no
 * native dependency to bundle.
 */

import { GoogleAuthError, verifyGoogleIdToken } from "./google.js";
import { sendPasswordResetCode } from "./email.js";

const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000;
/** Reset codes: six digits, fifteen minutes, five tries, one a minute. */
const RESET_MINUTES = 15;
const RESET_ATTEMPTS = 5;
const RESET_RESEND_SECONDS = 60;
/**
 * The owner's Master PIN doubles as the recovery key when every admin sign-in
 * is lost. A deployment should set MASTER_OWNER_PIN (or VITE_MASTER_OWNER_PIN)
 * to its own secret; this default only keeps a fresh install working.
 */
const DEFAULT_OWNER_PIN = "HARBE-MASTER-2026";
const MAX_BODY_BYTES = 64 * 1024;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const MIN_PASSWORD = 8;

/**
 * Every deployment serves one farm, so a join code carries this farm's id.
 * A worker who claims it signs into the same records, branding and features.
 */
const FARM_ID = "farm";
const INVITE_PREFIX = "FRM";
/** No 0/O/1/I, so a code read over the phone is hard to mistype. */
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_LENGTH = 4;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function base64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function randomToken() {
  return base64Url(randomBytes(32));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function derivePassword(password, saltBase64) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: base64ToBytes(saltBase64),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

async function makePassword(password) {
  const salt = bytesToBase64(randomBytes(16));
  const hash = await derivePassword(password, salt);
  return { hash, salt };
}

async function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  const candidate = await derivePassword(password, salt);
  if (candidate.length !== expectedHash.length) return false;
  let difference = 0;
  for (let index = 0; index < candidate.length; index += 1) {
    difference |= candidate.charCodeAt(index) ^ expectedHash.charCodeAt(index);
  }
  return difference === 0;
}

function cleanFarm(value) {
  if (value === "hatchery") return "fish";
  return value === "hydroponics" || value === "poultry" || value === "fish" ? value : "all";
}

function publicAccount(row) {
  return {
    username: row.username,
    name: row.name,
    role: row.role === "admin" ? "admin" : "staff",
    staffId: row.staff_id || null,
    farm: cleanFarm(row.farm),
    phone: row.phone || null,
    jobTitle: row.job_title || null,
    farmId: row.farm_id || FARM_ID,
    email: row.email || null,
    picture: row.picture || null,
    googleLinked: Boolean(row.google_sub),
    hasPassword: Boolean(row.password_hash),
    needsFarmSetup: Boolean(row.farm_setup),
    mustChangePassword: Boolean(row.must_change),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    lastLoginAt: row.last_login_at || null,
  };
}

function username(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Emails are stored lowercase, so linking never depends on capitalisation. */
function cleanEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase().slice(0, 160) : "";
}

function emailProblem(value) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    return "Enter a valid email address.";
  }
  return null;
}

/** A Google owner gets a readable username derived from their email. */
function usernameFromEmail(email) {
  const base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 24);
  return base.length >= 3 ? base : "owner";
}

/** Six digits from the platform CSPRNG, not Math.random(). */
function resetCode() {
  const bytes = randomBytes(4);
  const value = new DataView(bytes.buffer).getUint32(0) % 1000000;
  return String(value).padStart(6, "0");
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

function cleanName(value) {
  return typeof value === "string" ? value.trim().slice(0, 80) : "";
}

function passwordProblem(value) {
  if (typeof value !== "string" || value.length < MIN_PASSWORD) {
    return `Use a password of at least ${MIN_PASSWORD} characters.`;
  }
  if (value.length > 200) return "That password is too long.";
  return null;
}

function usernameProblem(value) {
  if (!USERNAME_PATTERN.test(value)) {
    return "Use 3–32 characters: lowercase letters, numbers, dots, dashes or underscores.";
  }
  return null;
}

/** A phone number is stored as digits only, so +233 and 0233 still match. */
function cleanPhone(value) {
  return typeof value === "string" ? value.replace(/\D/g, "").slice(0, 15) : "";
}

function phoneProblem(digits) {
  if (digits.length < 7) return "Enter a phone number with at least 7 digits.";
  return null;
}

/** "frm8492", "FRM-8492" and "frm 8492" all resolve to the same code. */
function canonicalCode(value) {
  const compact =
    typeof value === "string" ? value.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  const pattern = new RegExp(`^${INVITE_PREFIX}[A-Z0-9]{${INVITE_LENGTH}}$`);
  if (!pattern.test(compact)) return "";
  return `${INVITE_PREFIX}-${compact.slice(INVITE_PREFIX.length)}`;
}

function newInviteCode() {
  let body = "";
  for (let index = 0; index < INVITE_LENGTH; index += 1) {
    body += INVITE_ALPHABET[randomBytes(1)[0] % INVITE_ALPHABET.length];
  }
  return `${INVITE_PREFIX}-${body}`;
}

function publicInvite(row) {
  return {
    code: row.code,
    name: row.name,
    phone: row.phone || "",
    role: row.role || "Staff",
    status: row.status === "claimed" ? "claimed" : "pending",
    farmId: row.farm_id || FARM_ID,
    createdAt: row.created_at || null,
    claimedAt: row.claimed_at || null,
    claimedUsername: row.claimed_username || null,
  };
}

async function readBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) return { error: "That request is too large." };
  try {
    const body = await request.json();
    if (!body || typeof body !== "object") return { error: "Send a JSON object." };
    return { body };
  } catch {
    return { error: "Send valid JSON." };
  }
}

async function currentSession(request, store) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const session = await store.getSession(tokenHash);
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await store.deleteSession(tokenHash);
    return null;
  }
  const account = await store.getAccount(session.username);
  if (!account) {
    await store.deleteSession(tokenHash);
    return null;
  }
  return { account, tokenHash };
}

/** Resolve the signed-in account, or null when the request has no valid session. */
export async function requireSession(request, store) {
  await store.ensure();
  return currentSession(request, store);
}

async function issueSession(store, account) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await store.putSession({
    tokenHash,
    username: account.username,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });
  await store.touchLogin(account.username, now.toISOString());
  return {
    token,
    user: publicAccount({ ...account, last_login_at: now.toISOString() }),
  };
}

/**
 * Handle /api/auth/*. Returns null for any other path so the caller can fall
 * through to sync or static assets.
 */
export async function handleAuthRequest(request, store, options = {}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/auth/")) return null;

  await store.ensure();
  const method = request.method.toUpperCase();
  const route = url.pathname.slice("/api/auth/".length).replace(/\/+$/, "");
  const ownerPin =
    typeof options.ownerPin === "string" && options.ownerPin.trim()
      ? options.ownerPin.trim()
      : DEFAULT_OWNER_PIN;

  if (route === "status" && method === "GET") {
    const total = await store.countAccounts();
    return json({ hasAdmin: total > 0 });
  }

  if (route === "setup" && method === "POST") {
    if ((await store.countAccounts()) > 0) {
      return json({ error: "This farm already has accounts. Sign in instead." }, 403);
    }
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const name = cleanName(parsed.body.name);
    const login = username(parsed.body.username);
    const problem = usernameProblem(login) || passwordProblem(parsed.body.password);
    if (!name || name.length < 2) return json({ error: "Enter the admin's full name." }, 400);
    if (problem) return json({ error: problem }, 400);

    const now = new Date().toISOString();
    const { hash, salt } = await makePassword(parsed.body.password);
    const account = {
      username: login,
      name,
      role: "admin",
      staff_id: null,
      farm: "all",
      password_hash: hash,
      password_salt: salt,
      must_change: 0,
      created_at: now,
      updated_at: now,
      last_login_at: now,
    };
    await store.putAccount(account);
    return json(await issueSession(store, account), 201);
  }

  if (route === "login" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const login = username(parsed.body.username);
    // An email address signs in to the same account as its username.
    const account = login.includes("@")
      ? await store.getAccountByEmail(login)
      : login
        ? await store.getAccount(login)
        : null;
    const valid =
      account &&
      (await verifyPassword(parsed.body.password, account.password_salt, account.password_hash));
    if (!valid) {
      if (account && !account.password_hash) {
        return json(
          {
            error: "This farm account uses Google Sign-In.",
            detail: "Tap Continue with Google on the sign-in screen — no password needed.",
            provider: "google",
          },
          403,
        );
      }
      return json({ error: "That username and password do not match." }, 401);
    }
    return json(await issueSession(store, account));
  }

  /**
   * Google sign-in, with verified-email account linking. A token from Google
   * proves the email; an existing account with that email keeps its records and
   * simply gains the Google login instead of a duplicate farm profile.
   */
  if (route === "google" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);

    let profile;
    try {
      profile = await verifyGoogleIdToken(parsed.body.credential, options.google);
    } catch (error) {
      if (error instanceof GoogleAuthError) {
        return json({ error: error.message, detail: error.detail || undefined }, error.status);
      }
      throw error;
    }

    const byGoogle = await store.getAccountByGoogleSub(profile.sub);
    if (byGoogle) {
      const refreshed = {
        ...byGoogle,
        email: profile.email || byGoogle.email || null,
        picture: profile.picture || byGoogle.picture || null,
        name: byGoogle.name || profile.name,
      };
      await store.putAccount(refreshed);
      return json(await issueSession(store, refreshed));
    }

    const existing = await store.getAccountByEmail(profile.email);
    if (existing) {
      if (existing.google_sub && existing.google_sub !== profile.sub) {
        return json(
          {
            error: "That email is already linked to a different Google account.",
            detail: "Sign in with the Google account you linked before.",
          },
          409,
        );
      }
      const linked = {
        ...existing,
        email: existing.email || profile.email,
        google_sub: profile.sub,
        picture: existing.picture || profile.picture || null,
        name: existing.name || profile.name,
        updated_at: new Date().toISOString(),
      };
      await store.putAccount(linked);
      return json(await issueSession(store, linked));
    }

    // First Google sign-in for this farm: a Farm Owner account, ready for setup.
    const now = new Date().toISOString();
    let login = usernameFromEmail(profile.email);
    for (let attempt = 1; await store.getAccount(login); attempt += 1) {
      login = `${usernameFromEmail(profile.email).slice(0, 26)}${attempt}`;
      if (attempt > 999) return json({ error: "Could not choose a username. Try again." }, 500);
    }
    const account = {
      username: login,
      name: profile.name || login,
      role: "admin",
      staff_id: null,
      farm: "all",
      email: profile.email,
      picture: profile.picture || null,
      google_sub: profile.sub,
      // No password yet: the account signs in with Google until one is set.
      password_hash: "",
      password_salt: "",
      must_change: 0,
      farm_setup: 1,
      created_at: now,
      updated_at: now,
      last_login_at: now,
    };
    await store.putAccount(account);
    return json(await issueSession(store, account), 201);
  }

  /**
   * Forgot password: tells the person how their account signs in, and only
   * emails a code when a password actually exists to reset.
   */
  if (route === "forgot" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const email = cleanEmail(parsed.body.email);
    const problem = emailProblem(email);
    if (problem) return json({ error: problem }, 400);

    const account = await store.getAccountByEmail(email);
    if (!account) return json({ provider: "none" });
    if (!account.password_hash) return json({ provider: "google" });

    const previous = await store.getReset(email);
    if (previous && Date.now() - new Date(previous.created_at).getTime() < RESET_RESEND_SECONDS * 1000) {
      return json(
        { error: "A code was just sent. Wait a minute before asking for another." },
        429,
      );
    }

    const code = resetCode();
    const now = new Date();
    await store.putReset({
      email,
      code_hash: await sha256Hex(`${email}|${code}`),
      expires_at: new Date(now.getTime() + RESET_MINUTES * 60 * 1000).toISOString(),
      attempts: 0,
      created_at: now.toISOString(),
    });

    const delivery = await sendPasswordResetCode({
      apiKey: options.mail?.apiKey,
      from: options.mail?.from,
      to: email,
      code,
      farmName: options.farmName,
      expiresMinutes: RESET_MINUTES,
    });

    if (!delivery.sent) {
      if (options.devMode) {
        // The local dev server has no email provider: show the code in its log
        // and in the response so the in-app reset flow can be tested.
        console.log(`[harbe] password reset code for ${email}: ${code}`);
        return json({
          provider: "password",
          sent: false,
          devCode: code,
          message: "No email provider is configured in development, so the code is shown here.",
        });
      }
      return json(
        {
          error: "Password reset email is not set up on this server yet.",
          detail:
            delivery.reason === "not-configured"
              ? "Set RESEND_API_KEY and MAIL_FROM on the deployment, then try again."
              : "The email provider could not send the code. Try again shortly.",
        },
        503,
      );
    }
    return json({ provider: "password", sent: true });
  }

  if (route === "reset-otp" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const email = cleanEmail(parsed.body.email);
    const code = typeof parsed.body.code === "string" ? parsed.body.code.replace(/\D/g, "") : "";
    const problem = emailProblem(email) || passwordProblem(parsed.body.newPassword);
    if (problem) return json({ error: problem }, 400);
    if (code.length !== 6) return json({ error: "Enter the 6-digit code from your email." }, 400);

    const record = await store.getReset(email);
    if (!record) return json({ error: "Request a new reset code." }, 400);
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await store.deleteReset(email);
      return json({ error: "That code has expired. Request a new one." }, 400);
    }
    if (Number(record.attempts) >= RESET_ATTEMPTS) {
      return json({ error: "Too many tries. Request a new code." }, 429);
    }

    const matches = safeEqual(record.code_hash, await sha256Hex(`${email}|${code}`));
    if (!matches) {
      await store.putReset({ ...record, attempts: Number(record.attempts) + 1 });
      return json({ error: "That code is not correct." }, 403);
    }

    const account = await store.getAccountByEmail(email);
    if (!account) return json({ error: "That farm account no longer exists." }, 404);
    const { hash, salt } = await makePassword(parsed.body.newPassword);
    const updated = {
      ...account,
      password_hash: hash,
      password_salt: salt,
      must_change: 0,
      updated_at: new Date().toISOString(),
    };
    await store.putAccount(updated);
    await store.deleteReset(email);
    await store.deleteUserSessions(account.username);
    return json(await issueSession(store, updated));
  }

  // Public: a worker redeems the single-use code their farm owner sent them.
  if (route === "join" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);

    const phone = cleanPhone(parsed.body.phone);
    const problem = phoneProblem(phone) || passwordProblem(parsed.body.password);
    if (problem) return json({ error: problem }, 400);

    const code = canonicalCode(parsed.body.code);
    if (!code) {
      return json({ error: "That join code is not valid. Check it and try again." }, 400);
    }

    const invite = await store.getInvite(code);
    if (!invite) {
      return json({ error: "No staff invite matches that join code. Ask your owner for a new one." }, 404);
    }
    if (invite.status !== "pending") {
      return json({ error: "That join code has already been used. Ask your owner for a new one." }, 409);
    }
    if (invite.phone && cleanPhone(invite.phone) !== phone) {
      return json({ error: "That join code was sent to a different phone number." }, 403);
    }
    if (await store.getAccount(phone)) {
      return json(
        { error: "That phone number already has a sign-in. Sign in instead, or ask your owner to reset its password." },
        409,
      );
    }

    const now = new Date().toISOString();
    const { hash, salt } = await makePassword(parsed.body.password);

    // Claim first: a code can only ever be redeemed once, even on two phones.
    const claimed = await store.claimInvite(code, phone, now);
    if (!claimed) {
      return json({ error: "That join code has already been used. Ask your owner for a new one." }, 409);
    }

    const account = {
      // The phone number is the sign-in name, so nothing extra has to be invented.
      username: phone,
      name: invite.name,
      role: "staff",
      staff_id: null,
      farm: "all",
      phone,
      job_title: invite.role || "Staff",
      farm_id: invite.farm_id || FARM_ID,
      password_hash: hash,
      password_salt: salt,
      must_change: 0,
      created_at: now,
      updated_at: now,
      last_login_at: now,
    };
    await store.putAccount(account);
    return json(await issueSession(store, account), 201);
  }

  /**
   * Owner recovery: the Master PIN proves this is the owner, so they can create
   * — or reset — an admin sign-in when the only admin password is lost. Staff
   * usernames can never be taken over this way.
   */
  if (route === "owner-recovery" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const pin = typeof parsed.body.pin === "string" ? parsed.body.pin.trim() : "";
    if (!pin || pin !== ownerPin) {
      return json({ error: "That Owner Master PIN is not correct." }, 403);
    }

    const name = cleanName(parsed.body.name);
    const login = username(parsed.body.username);
    const problem = usernameProblem(login) || passwordProblem(parsed.body.password);
    if (!name || name.length < 2) return json({ error: "Enter the owner's full name." }, 400);
    if (problem) return json({ error: problem }, 400);

    const existing = await store.getAccount(login);
    if (existing && existing.role !== "admin") {
      return json(
        { error: "That username belongs to a staff sign-in. Choose a different owner username." },
        409,
      );
    }

    const now = new Date().toISOString();
    const { hash, salt } = await makePassword(parsed.body.password);
    const account = {
      username: login,
      name,
      role: "admin",
      staff_id: existing?.staff_id || null,
      farm: "all",
      password_hash: hash,
      password_salt: salt,
      must_change: 0,
      created_at: existing?.created_at || now,
      updated_at: now,
      last_login_at: now,
    };
    await store.putAccount(account);
    // Any session from the old password ends, on every device.
    await store.deleteUserSessions(login);
    return json(await issueSession(store, account), 201);
  }

  if (route === "logout" && method === "POST") {
    const session = await currentSession(request, store);
    if (session) await store.deleteSession(session.tokenHash);
    return json({ ok: true });
  }

  if (route === "me" && method === "GET") {
    const session = await currentSession(request, store);
    if (!session) return json({ error: "Your session has ended. Sign in again." }, 401);
    return json({ user: publicAccount(session.account) });
  }

  if (route === "password" && method === "POST") {
    const session = await currentSession(request, store);
    if (!session) return json({ error: "Your session has ended. Sign in again." }, 401);
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const problem = passwordProblem(parsed.body.newPassword);
    if (problem) return json({ error: problem }, 400);

    // A temporary password just proved at sign-in does not need to be retyped.
    if (!session.account.must_change) {
      const currentOk = await verifyPassword(
        parsed.body.currentPassword,
        session.account.password_salt,
        session.account.password_hash,
      );
      if (!currentOk) return json({ error: "Your current password is not correct." }, 403);
    }

    const { hash, salt } = await makePassword(parsed.body.newPassword);
    const account = {
      ...session.account,
      password_hash: hash,
      password_salt: salt,
      must_change: 0,
      updated_at: new Date().toISOString(),
    };
    await store.putAccount(account);
    return json({ user: publicAccount(account) });
  }

  /* Signed-in account actions. */
  const accountSession = await currentSession(request, store);
  if (!accountSession) return json({ error: "Your session has ended. Sign in again." }, 401);

  if (route === "google/link" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    let profile;
    try {
      profile = await verifyGoogleIdToken(parsed.body.credential, options.google);
    } catch (error) {
      if (error instanceof GoogleAuthError) {
        return json({ error: error.message, detail: error.detail || undefined }, error.status);
      }
      throw error;
    }

    const current = accountSession.account;
    const owner = await store.getAccountByGoogleSub(profile.sub);
    if (owner && owner.username !== current.username) {
      return json(
        { error: "That Google account is already linked to another farm sign-in." },
        409,
      );
    }
    if (current.google_sub && current.google_sub !== profile.sub) {
      return json({ error: "This sign-in already has a different Google account linked." }, 409);
    }
    if (current.email && current.email.toLowerCase() !== profile.email) {
      return json(
        {
          error: `Sign in with the Google account for ${current.email}.`,
          detail: "Google accounts link only to the same verified email address.",
        },
        409,
      );
    }

    const linked = {
      ...current,
      email: current.email || profile.email,
      google_sub: profile.sub,
      picture: current.picture || profile.picture || null,
      name: current.name || profile.name,
      updated_at: new Date().toISOString(),
    };
    await store.putAccount(linked);
    return json({ user: publicAccount(linked) });
  }

  if (route === "google/unlink" && method === "POST") {
    if (!accountSession.account.google_sub) {
      return json({ error: "This sign-in has no Google account linked." }, 400);
    }
    if (!accountSession.account.password_hash) {
      return json(
        {
          error: "Set a password before removing Google Sign-In, or you will be locked out.",
          detail: "Use “Forgot password?” with this email to choose a password first.",
        },
        409,
      );
    }
    const unlinked = {
      ...accountSession.account,
      google_sub: null,
      updated_at: new Date().toISOString(),
    };
    await store.putAccount(unlinked);
    return json({ user: publicAccount(unlinked) });
  }

  if (route === "farm-setup" && method === "POST") {
    if (!accountSession.account.farm_setup) {
      return json({ user: publicAccount(accountSession.account) });
    }
    const updated = {
      ...accountSession.account,
      farm_setup: 0,
      updated_at: new Date().toISOString(),
    };
    await store.putAccount(updated);
    return json({ user: publicAccount(updated) });
  }

  /* Everything below is admin-only. */
  const session = await currentSession(request, store);
  if (!session) return json({ error: "Your session has ended. Sign in again." }, 401);
  if (session.account.role !== "admin") {
    return json({ error: "Only an admin can manage sign-ins." }, 403);
  }

  if (route === "users" && method === "GET") {
    const rows = await store.listAccounts();
    return json({
      accounts: rows
        .map(publicAccount)
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  }

  if (route === "users" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const login = username(parsed.body.username);
    const name = cleanName(parsed.body.name);
    const problem = usernameProblem(login) || passwordProblem(parsed.body.password);
    if (!name) return json({ error: "Enter the person's name." }, 400);
    if (problem) return json({ error: problem }, 400);
    if (await store.getAccount(login)) {
      return json({ error: "That username is already taken." }, 409);
    }
    const now = new Date().toISOString();
    const { hash, salt } = await makePassword(parsed.body.password);
    const account = {
      username: login,
      name,
      role: parsed.body.role === "admin" ? "admin" : "staff",
      staff_id: typeof parsed.body.staffId === "string" ? parsed.body.staffId : null,
      farm: cleanFarm(parsed.body.farm),
      password_hash: hash,
      password_salt: salt,
      // The admin chose this password, so the person must set their own next.
      must_change: 1,
      created_at: now,
      updated_at: now,
      last_login_at: null,
    };
    await store.putAccount(account);
    return json({ account: publicAccount(account) }, 201);
  }

  if (route === "users/reset" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const login = username(parsed.body.username);
    if (login === session.account.username) {
      return json({ error: "Use “Change my password” to reset your own sign-in." }, 400);
    }
    const problem = passwordProblem(parsed.body.password);
    if (problem) return json({ error: problem }, 400);
    const account = await store.getAccount(login);
    if (!account) return json({ error: "That sign-in no longer exists." }, 404);
    const { hash, salt } = await makePassword(parsed.body.password);
    const updated = {
      ...account,
      password_hash: hash,
      password_salt: salt,
      must_change: 1,
      updated_at: new Date().toISOString(),
    };
    await store.putAccount(updated);
    // Old sessions end immediately, so a lost phone cannot keep using the app.
    await store.deleteUserSessions(login);
    return json({ account: publicAccount(updated) });
  }

  if (route === "users/remove" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);
    const login = username(parsed.body.username);
    if (login === session.account.username) {
      return json({ error: "You cannot remove the account you are signed in with." }, 400);
    }
    if (!(await store.getAccount(login))) {
      return json({ error: "That sign-in no longer exists." }, 404);
    }
    await store.deleteAccount(login);
    await store.deleteUserSessions(login);
    return json({ ok: true });
  }

  if (route === "invites" && method === "GET") {
    const rows = await store.listInvites();
    return json({ invites: rows.map(publicInvite) });
  }

  if (route === "invites" && method === "POST") {
    const parsed = await readBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);

    const name = cleanName(parsed.body.name);
    const phone = cleanPhone(parsed.body.phone);
    const role =
      typeof parsed.body.role === "string" ? parsed.body.role.trim().slice(0, 60) : "";

    if (!name || name.length < 2) return json({ error: "Enter the staff member's name." }, 400);
    const problem = phoneProblem(phone);
    if (problem) return json({ error: problem }, 400);
    if (!role) return json({ error: "Choose the staff member's role." }, 400);

    let code = "";
    for (let attempt = 0; attempt < 25 && !code; attempt += 1) {
      const candidate = newInviteCode();
      if (!(await store.getInvite(candidate))) code = candidate;
    }
    if (!code) {
      return json({ error: "Could not generate a join code. Try again." }, 500);
    }

    const invite = {
      code,
      farm_id: FARM_ID,
      name,
      phone,
      role,
      status: "pending",
      created_at: new Date().toISOString(),
      claimed_at: null,
      claimed_username: null,
    };
    await store.putInvite(invite);
    return json({ invite: publicInvite(invite) }, 201);
  }

  return json({ error: "Unknown account action." }, 404);
}

/** D1-backed store used by the deployed Worker. */
export function d1Store(db) {
  let ready = null;
  function ensure() {
    if (!ready) {
      ready = (async () => {
        await db
          .prepare(
            `CREATE TABLE IF NOT EXISTS accounts (
               username TEXT PRIMARY KEY,
               name TEXT NOT NULL,
               role TEXT NOT NULL,
               staff_id TEXT,
               password_hash TEXT NOT NULL,
               password_salt TEXT NOT NULL,
               must_change INTEGER NOT NULL DEFAULT 0,
               farm TEXT,
               phone TEXT,
               job_title TEXT,
               farm_id TEXT,
               email TEXT,
               picture TEXT,
               google_sub TEXT,
               farm_setup INTEGER NOT NULL DEFAULT 0,
               created_at TEXT NOT NULL,
               updated_at TEXT NOT NULL,
               last_login_at TEXT
             )`,
          )
          .run();
        // Older deployments created the table without these columns.
        for (const column of [
          "farm TEXT",
          "phone TEXT",
          "job_title TEXT",
          "farm_id TEXT",
          "email TEXT",
          "picture TEXT",
          "google_sub TEXT",
          "farm_setup INTEGER NOT NULL DEFAULT 0",
        ]) {
          await db
            .prepare(`ALTER TABLE accounts ADD COLUMN ${column}`)
            .run()
            .catch(() => undefined);
        }
        await db
          .prepare(
            `CREATE TABLE IF NOT EXISTS staff_invites (
               code TEXT PRIMARY KEY,
               farm_id TEXT NOT NULL,
               name TEXT NOT NULL,
               phone TEXT,
               role TEXT NOT NULL,
               status TEXT NOT NULL DEFAULT 'pending',
               created_at TEXT NOT NULL,
               claimed_at TEXT,
               claimed_username TEXT
             )`,
          )
          .run();
        await db
          .prepare(
            `CREATE TABLE IF NOT EXISTS password_resets (
               email TEXT PRIMARY KEY,
               code_hash TEXT NOT NULL,
               expires_at TEXT NOT NULL,
               attempts INTEGER NOT NULL DEFAULT 0,
               created_at TEXT NOT NULL
             )`,
          )
          .run();
        await db
          .prepare(
            `CREATE INDEX IF NOT EXISTS accounts_email ON accounts(email)`,
          )
          .run()
          .catch(() => undefined);
        await db
          .prepare(
            `CREATE TABLE IF NOT EXISTS auth_sessions (
               token_hash TEXT PRIMARY KEY,
               username TEXT NOT NULL,
               created_at TEXT NOT NULL,
               expires_at TEXT NOT NULL
             )`,
          )
          .run();
      })();
    }
    return ready;
  }

  return {
    ensure,
    async countAccounts() {
      await ensure();
      const row = await db.prepare("SELECT COUNT(*) AS total FROM accounts").first();
      return Number(row?.total ?? 0);
    },
    async getAccount(login) {
      await ensure();
      return (
        (await db.prepare("SELECT * FROM accounts WHERE username = ?").bind(login).first()) || null
      );
    },
    async putAccount(account) {
      await ensure();
      await db
        .prepare(
          `INSERT INTO accounts
             (username, name, role, staff_id, farm, phone, job_title, farm_id,
              email, picture, google_sub, farm_setup,
              password_hash, password_salt, must_change, created_at, updated_at, last_login_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(username) DO UPDATE SET
             name = excluded.name,
             role = excluded.role,
             staff_id = excluded.staff_id,
             farm = excluded.farm,
             phone = excluded.phone,
             job_title = excluded.job_title,
             farm_id = excluded.farm_id,
             email = excluded.email,
             picture = excluded.picture,
             google_sub = excluded.google_sub,
             farm_setup = excluded.farm_setup,
             password_hash = excluded.password_hash,
             password_salt = excluded.password_salt,
             must_change = excluded.must_change,
             updated_at = excluded.updated_at,
             last_login_at = excluded.last_login_at`,
        )
        .bind(
          account.username,
          account.name,
          account.role,
          account.staff_id || null,
          cleanFarm(account.farm),
          account.phone || null,
          account.job_title || null,
          account.farm_id || FARM_ID,
          account.email || null,
          account.picture || null,
          account.google_sub || null,
          account.farm_setup ? 1 : 0,
          account.password_hash || "",
          account.password_salt || "",
          account.must_change ? 1 : 0,
          account.created_at,
          account.updated_at,
          account.last_login_at || null,
        )
        .run();
    },
    async touchLogin(login, at) {
      await ensure();
      await db.prepare("UPDATE accounts SET last_login_at = ? WHERE username = ?").bind(at, login).run();
    },
    async getAccountByEmail(email) {
      await ensure();
      return (
        (await db.prepare("SELECT * FROM accounts WHERE lower(email) = ?").bind(email).first()) ||
        null
      );
    },
    async getAccountByGoogleSub(sub) {
      await ensure();
      return (
        (await db.prepare("SELECT * FROM accounts WHERE google_sub = ?").bind(sub).first()) || null
      );
    },
    async putReset(record) {
      await ensure();
      await db
        .prepare(
          `INSERT INTO password_resets (email, code_hash, expires_at, attempts, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(email) DO UPDATE SET
             code_hash = excluded.code_hash,
             expires_at = excluded.expires_at,
             attempts = excluded.attempts,
             created_at = excluded.created_at`,
        )
        .bind(
          record.email,
          record.code_hash,
          record.expires_at,
          Number(record.attempts) || 0,
          record.created_at,
        )
        .run();
    },
    async getReset(email) {
      await ensure();
      return (
        (await db.prepare("SELECT * FROM password_resets WHERE email = ?").bind(email).first()) ||
        null
      );
    },
    async deleteReset(email) {
      await ensure();
      await db.prepare("DELETE FROM password_resets WHERE email = ?").bind(email).run();
    },
    async deleteAccount(login) {
      await ensure();
      await db.prepare("DELETE FROM accounts WHERE username = ?").bind(login).run();
    },
    async listAccounts() {
      await ensure();
      const result = await db.prepare("SELECT * FROM accounts ORDER BY name ASC").all();
      return result.results || [];
    },
    async putSession(session) {
      await ensure();
      await db
        .prepare(
          `INSERT INTO auth_sessions (token_hash, username, created_at, expires_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(token_hash) DO UPDATE SET
             username = excluded.username,
             created_at = excluded.created_at,
             expires_at = excluded.expires_at`,
        )
        .bind(session.tokenHash, session.username, session.createdAt, session.expiresAt)
        .run();
    },
    async getSession(tokenHash) {
      await ensure();
      return (
        (await db.prepare("SELECT * FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).first()) ||
        null
      );
    },
    async deleteSession(tokenHash) {
      await ensure();
      await db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
    },
    async deleteUserSessions(login) {
      await ensure();
      await db.prepare("DELETE FROM auth_sessions WHERE username = ?").bind(login).run();
    },
    async listInvites() {
      await ensure();
      const result = await db
        .prepare("SELECT * FROM staff_invites ORDER BY created_at DESC")
        .all();
      return result.results || [];
    },
    async getInvite(code) {
      await ensure();
      return (
        (await db.prepare("SELECT * FROM staff_invites WHERE code = ?").bind(code).first()) ||
        null
      );
    },
    async putInvite(invite) {
      await ensure();
      await db
        .prepare(
          `INSERT INTO staff_invites
             (code, farm_id, name, phone, role, status, created_at, claimed_at, claimed_username)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(code) DO UPDATE SET
             farm_id = excluded.farm_id,
             name = excluded.name,
             phone = excluded.phone,
             role = excluded.role,
             status = excluded.status,
             claimed_at = excluded.claimed_at,
             claimed_username = excluded.claimed_username`,
        )
        .bind(
          invite.code,
          invite.farm_id || FARM_ID,
          invite.name,
          invite.phone || null,
          invite.role,
          invite.status === "claimed" ? "claimed" : "pending",
          invite.created_at,
          invite.claimed_at || null,
          invite.claimed_username || null,
        )
        .run();
    },
    async claimInvite(code, login, at) {
      await ensure();
      const result = await db
        .prepare(
          "UPDATE staff_invites SET status = 'claimed', claimed_at = ?, claimed_username = ? WHERE code = ? AND status = 'pending'",
        )
        .bind(at, login, code)
        .run();
      return Boolean(result.meta && result.meta.changes);
    },
  };
}
