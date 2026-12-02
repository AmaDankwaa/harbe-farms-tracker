/**
 * Box pick-up availability shared by facility suppliers and the farm team.
 *
 * Suppliers submit through the public /api/pickups route; the team reads the
 * same list with its signed-in session and ticks pick-ups off once collected.
 */

export type BoxPickupStatus = "pending" | "picked-up";

export type BoxPickup = {
  id: string;
  facilityName: string;
  quantity: number;
  notes: string;
  submittedAt: string;
  status: BoxPickupStatus;
  pickedUpAt: string | null;
};

export type BoxPickupInput = {
  facilityName: string;
  quantity: number;
  notes: string;
};

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(body?.error || "The box pick-up service did not respond.");
  }
  return body as T;
}

function authHeaders(token: string): HeadersInit {
  return { authorization: `Bearer ${token}` };
}

/** Saved facility names, so a supplier can pick one instead of retyping it. */
export async function fetchPickupFacilities(): Promise<string[]> {
  try {
    const response = await fetch("/api/pickups/facilities");
    if (!response.ok) return [];
    const body = await readJson<{ facilities?: string[] }>(response);
    return Array.isArray(body.facilities)
      ? body.facilities.filter((name): name is string => typeof name === "string" && Boolean(name))
      : [];
  } catch {
    return [];
  }
}

/** Public submission from a facility; no sign-in required. */
export async function submitBoxPickup(input: BoxPickupInput): Promise<BoxPickup> {
  const response = await fetch("/api/pickups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = await readJson<{ pickup: BoxPickup }>(response);
  return body.pickup;
}

/** Pending and completed pick-ups for the signed-in team. */
export async function fetchBoxPickups(token: string): Promise<BoxPickup[]> {
  const response = await fetch("/api/pickups", { headers: authHeaders(token) });
  const body = await readJson<{ pickups: BoxPickup[] }>(response);
  return Array.isArray(body.pickups) ? body.pickups : [];
}

/** Mark a pick-up collected; the server records the completion time. */
export async function completeBoxPickup(token: string, id: string): Promise<BoxPickup> {
  const response = await fetch("/api/pickups/complete", {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ id }),
  });
  const body = await readJson<{ pickup: BoxPickup }>(response);
  return body.pickup;
}
