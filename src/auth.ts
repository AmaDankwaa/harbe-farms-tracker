/**
 * Sign-in and account management.
 *
 * The session is cached on this device so the app still opens when there is no
 * signal; the server is only asked to confirm the session when the device is
 * online. Every account is a real staff sign-in — admin included.
 */

export type AuthRole = "admin" | "staff";

/** Which farm business a sign-in may open. */
export type FarmAccess = "all" | "hydroponics" | "poultry" | "fish";

export const FARM_ACCESS_OPTIONS: { id: FarmAccess; label: string }[] = [
  { id: "all", label: "All farms" },
  { id: "hydroponics", label: "Hydroponics only" },
  { id: "poultry", label: "Poultry only" },
  { id: "fish", label: "Fish farm only" },
];

export function farmAccessLabel(farm: FarmAccess | undefined): string {
  return FARM_ACCESS_OPTIONS.find((option) => option.id === (farm ?? "all"))?.label ?? "All farms";
}

export type AuthUser = {
  username: string;
  name: string;
  role: AuthRole;
  staffId: string | null;
  /** Farm business this sign-in can open; admin always sees every farm. */
  farm?: FarmAccess;
  /** Set for a worker who joined with a staff invite code. */
  phone?: string | null;
  /** The role the owner assigned when the invite code was generated. */
  jobTitle?: string | null;
  /** The farm this account belongs to; joins link the worker to this farm. */
  farmId?: string | null;
  /** Verified Google email, once the account has signed in or linked Google. */
  email?: string | null;
  /** Google profile photo URL, shown in the account settings. */
  picture?: string | null;
  googleLinked?: boolean;
  /** False for a Google-only account: there is no password to reset yet. */
  hasPassword?: boolean;
  /** A new Google farm owner must name and set up the farm first. */
  needsFarmSetup?: boolean;
  mustChangePassword: boolean;
};

export type AuthSession = {
  token: string;
  user: AuthUser;
};

export type AccountSummary = {
  username: string;
  name: string;
  role: AuthRole;
  staffId: string | null;
  farm?: FarmAccess;
  mustChangePassword: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
};

const SESSION_KEY = "crop-tracker.session.v1";

export class AuthError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

function cleanFarm(value: unknown): FarmAccess {
  // The old poultry hatchery is now the fish farm's hatchery arm.
  if (value === "hatchery") return "fish";
  return value === "hydroponics" || value === "poultry" || value === "fish" ? value : "all";
}

function cleanUser(value: unknown): AuthUser | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Partial<AuthUser>;
  if (typeof raw.username !== "string" || typeof raw.name !== "string") return null;
  return {
    username: raw.username,
    name: raw.name,
    role: raw.role === "admin" ? "admin" : "staff",
    staffId: typeof raw.staffId === "string" ? raw.staffId : null,
    farm: cleanFarm(raw.farm),
    phone: typeof raw.phone === "string" ? raw.phone : null,
    jobTitle: typeof raw.jobTitle === "string" ? raw.jobTitle : null,
    farmId: typeof raw.farmId === "string" ? raw.farmId : null,
    email: typeof raw.email === "string" ? raw.email : null,
    picture: typeof raw.picture === "string" ? raw.picture : null,
    googleLinked: raw.googleLinked === true,
    hasPassword: raw.hasPassword !== false,
    needsFarmSetup: raw.needsFarmSetup === true,
    mustChangePassword: raw.mustChangePassword === true,
  };
}

export function loadSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    const user = cleanUser(parsed.user);
    if (!user || typeof parsed.token !== "string" || !parsed.token) return null;
    return { token: parsed.token, user };
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): AuthSession {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Private mode can block storage; the session still works for this visit.
  }
  return session;
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing else to clear.
  }
}

async function api<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new AuthError(
      "Cannot reach the sign-in service. Check the connection and try again.",
    );
  }

  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string; detail?: string })
    | null;

  if (!response.ok) {
    const message = payload?.error
      ? `${payload.error}${payload.detail ? ` ${payload.detail}` : ""}`
      : `The sign-in service returned ${response.status}.`;
    throw new AuthError(message, response.status);
  }
  if (!payload) {
    throw new AuthError("The sign-in service is not available on this server yet.", response.status);
  }
  return payload;
}

export async function authStatus(): Promise<{ hasAdmin: boolean }> {
  return api<{ hasAdmin: boolean }>("/api/auth/status");
}

export async function setupAdmin(input: {
  name: string;
  username: string;
  password: string;
}): Promise<AuthSession> {
  return api<AuthSession>("/api/auth/setup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function signIn(login: string, password: string): Promise<AuthSession> {
  return api<AuthSession>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: login, password }),
  });
}

/**
 * Owner recovery: proves ownership with the Master PIN and reopens (or creates)
 * the admin sign-in. The PIN is checked by the server, never here.
 */
export async function recoverOwnerAccess(input: {
  pin: string;
  name: string;
  username: string;
  password: string;
}): Promise<AuthSession> {
  return api<AuthSession>("/api/auth/owner-recovery", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Google Sign-In: the server verifies the ID token and links by email. */
export async function signInWithGoogle(credential: string): Promise<AuthSession> {
  const result = await api<AuthSession>("/api/auth/google", {
    method: "POST",
    body: JSON.stringify({ credential }),
  });
  const user = cleanUser(result.user);
  if (!user || typeof result.token !== "string" || !result.token) {
    throw new AuthError("The server returned an invalid Google sign-in.", 500);
  }
  return { token: result.token, user };
}

export async function linkGoogleAccount(token: string, credential: string): Promise<AuthUser> {
  const result = await api<{ user: AuthUser }>(
    "/api/auth/google/link",
    { method: "POST", body: JSON.stringify({ credential }) },
    token,
  );
  const user = cleanUser(result.user);
  if (!user) throw new AuthError("The server returned an invalid account.", 500);
  return user;
}

export async function unlinkGoogleAccount(token: string): Promise<AuthUser> {
  const result = await api<{ user: AuthUser }>("/api/auth/google/unlink", { method: "POST" }, token);
  const user = cleanUser(result.user);
  if (!user) throw new AuthError("The server returned an invalid account.", 500);
  return user;
}

/** Clears the first-Google-sign-in flag once the farm profile is saved. */
export async function completeFarmSetup(token: string): Promise<AuthUser> {
  const result = await api<{ user: AuthUser }>("/api/auth/farm-setup", { method: "POST" }, token);
  const user = cleanUser(result.user);
  if (!user) throw new AuthError("The server returned an invalid account.", 500);
  return user;
}

export type ResetProvider = "google" | "password" | "none";

export type ResetLookup = {
  provider: ResetProvider;
  sent?: boolean;
  /** Local development only: the code when no email provider is configured. */
  devCode?: string;
  message?: string;
};

/** Checks how the account signs in before anything is emailed. */
export async function requestPasswordReset(email: string): Promise<ResetLookup> {
  return api<ResetLookup>("/api/auth/forgot", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordWithCode(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<AuthSession> {
  const result = await api<AuthSession>("/api/auth/reset-otp", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const user = cleanUser(result.user);
  if (!user || typeof result.token !== "string" || !result.token) {
    throw new AuthError("The server returned an invalid reset.", 500);
  }
  return { token: result.token, user };
}

export async function signOut(token: string): Promise<void> {
  await api("/api/auth/logout", { method: "POST" }, token).catch(() => undefined);
  clearSession();
}

export async function fetchMe(token: string): Promise<AuthUser> {
  const result = await api<{ user: AuthUser }>("/api/auth/me", {}, token);
  const user = cleanUser(result.user);
  if (!user) throw new AuthError("The server returned an invalid account.", 500);
  return user;
}

export async function changePassword(token: string, newPassword: string): Promise<AuthUser> {
  const result = await api<{ user: AuthUser }>(
    "/api/auth/password",
    { method: "POST", body: JSON.stringify({ newPassword }) },
    token,
  );
  const user = cleanUser(result.user);
  if (!user) throw new AuthError("The server returned an invalid account.", 500);
  return user;
}

export async function listAccounts(token: string): Promise<AccountSummary[]> {
  const result = await api<{ accounts: AccountSummary[] }>("/api/auth/users", {}, token);
  return Array.isArray(result.accounts) ? result.accounts : [];
}

export async function createAccount(
  token: string,
  input: {
    staffId: string;
    name: string;
    username: string;
    password: string;
    role?: AuthRole;
    farm?: FarmAccess;
  },
): Promise<AccountSummary> {
  const result = await api<{ account: AccountSummary }>(
    "/api/auth/users",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
  return result.account;
}

export async function resetAccountPassword(
  token: string,
  username: string,
  password: string,
): Promise<AccountSummary> {
  const result = await api<{ account: AccountSummary }>(
    "/api/auth/users/reset",
    { method: "POST", body: JSON.stringify({ username, password }) },
    token,
  );
  return result.account;
}

export async function removeAccount(token: string, username: string): Promise<void> {
  await api("/api/auth/users/remove", {
    method: "POST",
    body: JSON.stringify({ username }),
  }, token);
}

/** Shared helper for other API calls that need the signed-in session. */
export function authToken(): string | null {
  return loadSession()?.token ?? null;
}
