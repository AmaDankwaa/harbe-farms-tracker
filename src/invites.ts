/**
 * Staff invite codes.
 *
 * The owner adds a staff member, the server issues a unique single-use code,
 * and the worker redeems it from the welcome screen to create their own
 * sign-in on the same farm. The code is stored server-side, so the link works
 * from any phone and cannot be reused once claimed.
 */

import { AuthError, type AuthSession } from "./auth";

export type StaffInvite = {
  code: string;
  name: string;
  phone: string;
  role: string;
  status: "pending" | "claimed";
  farmId: string;
  createdAt: string | null;
  claimedAt: string | null;
  claimedUsername: string | null;
};

export type StaffRoleOption = {
  /** What the owner sees and what the worker's role is called. */
  id: string;
  label: string;
  /** The job title whose feature switches the role starts with. */
  jobTitle: string;
};

export const STAFF_ROLES: StaffRoleOption[] = [
  { id: "Attendant", label: "Attendant", jobTitle: "General Farm Worker" },
  { id: "Rider", label: "Rider", jobTitle: "Driver" },
  { id: "Operations Partner", label: "Operations Partner", jobTitle: "Lead Operations Partner" },
  { id: "Sorter", label: "Sorter", jobTitle: "Sorter" },
  { id: "Supervisor", label: "Supervisor", jobTitle: "Site Supervisor" },
  { id: "Sales & Accounts", label: "Sales & Accounts", jobTitle: "Sales & Accounts" },
];

/** A joined worker has no synced staff record yet; their role still grants tools. */
export function roleJobTitle(role: string | null | undefined): string {
  const match = STAFF_ROLES.find((option) => option.id === role);
  if (match) return match.jobTitle;
  const trimmed = role?.trim();
  return trimmed ? trimmed : "General Farm Worker";
}

/**
 * The Play Store listing, set with VITE_PLAY_STORE_URL on the deployment that
 * publishes the app. Until then the invite points at this web app, which can
 * be installed from the browser and always works.
 */
const PLAY_STORE_URL = (import.meta.env.VITE_PLAY_STORE_URL ?? "").trim();

export function appDownloadLink(): string {
  if (PLAY_STORE_URL) return PLAY_STORE_URL;
  if (typeof window !== "undefined") return `${window.location.origin}/`;
  return "";
}

export function inviteMessage(invite: StaffInvite, farmName: string): string {
  const farm = farmName.trim() || "our farm";
  return [
    `Hello ${invite.name}, you have been added to the ${farm} team.`,
    "",
    `1. Install or open the app: ${appDownloadLink()}`,
    "2. Choose “Join Existing Farm”.",
    `3. Enter phone ${formatPhone(invite.phone)}, join code ${invite.code} and a password you choose.`,
    "",
    `You were added as ${invite.role}. This code works once and is only for you.`,
  ].join("\n");
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return digits ? `+${digits}` : "";
}

/** wa.me needs a country code, so a local 0… number becomes Ghana's 233…. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) return `233${digits.slice(1)}`;
  return digits;
}

export function whatsappLink(phone: string, message: string): string {
  const number = whatsappNumber(phone);
  const query = `?text=${encodeURIComponent(message)}`;
  return number ? `https://wa.me/${number}${query}` : `https://wa.me/${query}`;
}

export function smsLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  return `sms:${digits}?body=${encodeURIComponent(message)}`;
}

function cleanInvite(value: unknown): StaffInvite | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Partial<StaffInvite>;
  if (typeof raw.code !== "string" || !raw.code) return null;
  return {
    code: raw.code,
    name: typeof raw.name === "string" ? raw.name : "",
    phone: typeof raw.phone === "string" ? raw.phone : "",
    role: typeof raw.role === "string" ? raw.role : "Staff",
    status: raw.status === "claimed" ? "claimed" : "pending",
    farmId: typeof raw.farmId === "string" ? raw.farmId : "",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : null,
    claimedAt: typeof raw.claimedAt === "string" ? raw.claimedAt : null,
    claimedUsername: typeof raw.claimedUsername === "string" ? raw.claimedUsername : null,
  };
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
    throw new AuthError("Cannot reach the sign-in service. Check the connection and try again.");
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

export async function listStaffInvites(token: string): Promise<StaffInvite[]> {
  const result = await api<{ invites: unknown[] }>("/api/auth/invites", {}, token);
  return Array.isArray(result.invites)
    ? result.invites.map(cleanInvite).filter((invite): invite is StaffInvite => invite !== null)
    : [];
}

export async function createStaffInvite(
  token: string,
  input: { name: string; phone: string; role: string },
): Promise<StaffInvite> {
  const result = await api<{ invite: unknown }>(
    "/api/auth/invites",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
  const invite = cleanInvite(result.invite);
  if (!invite) throw new AuthError("The server returned an invalid invite.", 500);
  return invite;
}

/** Redeem a code: creates the worker's own sign-in on this farm. */
export async function joinFarm(input: {
  phone: string;
  code: string;
  password: string;
}): Promise<AuthSession> {
  return api<AuthSession>("/api/auth/join", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
