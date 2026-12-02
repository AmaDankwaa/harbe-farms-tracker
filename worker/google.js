/**
 * Google Sign-In token verification.
 *
 * Android Credential Manager and Google Identity Services both hand the app a
 * signed ID token (a JWT). It is verified here, on the server, against Google's
 * published signing keys — never trusted as-is — so a forged token cannot
 * create or take over an account.
 *
 * Standard OAuth 2.0 / OpenID Connect only: no embedded WebView, which Google
 * blocks for sign-in.
 */

const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const CLOCK_SKEW_SECONDS = 60;

let cachedKeys = { keys: null, expiresAt: 0 };

function decodeBase64Url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

export class GoogleAuthError extends Error {
  constructor(message, status = 401, detail = "") {
    super(message);
    this.name = "GoogleAuthError";
    this.status = status;
    this.detail = detail;
  }
}

/** Google's key set, cached for the lifetime its Cache-Control allows. */
async function signingKeys(fetchJwks, refresh) {
  const now = Date.now();
  if (!refresh && cachedKeys.keys && cachedKeys.expiresAt > now) return cachedKeys.keys;

  let response;
  try {
    response = await (fetchJwks ? fetchJwks(JWKS_URL) : fetch(JWKS_URL));
  } catch {
    throw new GoogleAuthError("Google's sign-in keys could not be reached. Try again.", 503);
  }
  if (!response.ok) {
    throw new GoogleAuthError("Google's sign-in keys could not be reached. Try again.", 503);
  }
  const body = await response.json();
  const keys = Array.isArray(body.keys) ? body.keys : [];
  if (keys.length === 0) {
    throw new GoogleAuthError("Google returned no signing keys. Try again.", 503);
  }

  const maxAge = Number(
    String(response.headers.get("cache-control") || "").match(/max-age=(\d+)/)?.[1],
  );
  cachedKeys = {
    keys,
    expiresAt: now + (Number.isFinite(maxAge) && maxAge > 0 ? maxAge : 3600) * 1000,
  };
  return keys;
}

async function verifySignature(credential, options, refresh) {
  const [rawHeader, rawPayload, rawSignature] = credential.split(".");
  const header = decodeJson(rawHeader);
  if (header.alg !== "RS256") {
    throw new GoogleAuthError("Google did not return a valid sign-in token.", 400);
  }

  const keys = await signingKeys(options.fetchJwks, refresh);
  const jwk = keys.find((key) => key.kid === header.kid);
  if (!jwk) {
    // Google rotates its keys: refetch once before rejecting the token.
    if (refresh) {
      throw new GoogleAuthError("Google's sign-in token could not be verified. Try again.", 401);
    }
    return verifySignature(credential, options, true);
  }

  let key;
  try {
    key = await crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
  } catch {
    throw new GoogleAuthError("Google's sign-in key could not be used. Try again.", 503);
  }

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    decodeBase64Url(rawSignature),
    new TextEncoder().encode(`${rawHeader}.${rawPayload}`),
  );
  if (!valid) {
    throw new GoogleAuthError("Google's sign-in token did not verify. Try again.", 401);
  }
  return decodeJson(rawPayload);
}

/**
 * Verify a Google ID token and return the profile it proves.
 *
 * `options.audience` must be the Web Client ID the app was built with, so a
 * token minted for another site cannot sign in here. `options.fetchJwks` is a
 * test seam only.
 */
export async function verifyGoogleIdToken(credential, options = {}) {
  if (typeof credential !== "string" || credential.split(".").length !== 3) {
    throw new GoogleAuthError("Google did not return a valid sign-in token.", 400);
  }
  const audience = typeof options.audience === "string" ? options.audience.trim() : "";
  if (!audience) {
    throw new GoogleAuthError(
      "Google Sign-In is not configured on this server yet.",
      503,
      "Set GOOGLE_CLIENT_ID (the Web Client ID) and deploy again.",
    );
  }

  const payload = await verifySignature(credential, options, false);

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp + CLOCK_SKEW_SECONDS < now) {
    throw new GoogleAuthError("That Google sign-in has expired. Try again.", 401);
  }
  if (typeof payload.iat === "number" && payload.iat - CLOCK_SKEW_SECONDS > now) {
    throw new GoogleAuthError("That Google sign-in is not valid yet. Try again.", 401);
  }
  if (!ISSUERS.includes(payload.iss)) {
    throw new GoogleAuthError("That sign-in did not come from Google.", 401);
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(audience)) {
    throw new GoogleAuthError(
      "This Google sign-in was issued for a different app.",
      401,
      "The Web Client ID in the build does not match this server.",
    );
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (!payload.sub) {
    throw new GoogleAuthError("Google did not share an account id. Try again.", 401);
  }
  if (!email || !emailVerified) {
    throw new GoogleAuthError(
      "Google did not confirm an email address for this account.",
      403,
      "Use a Google account with a verified email address.",
    );
  }

  return {
    sub: String(payload.sub),
    email,
    emailVerified,
    name: typeof payload.name === "string" ? payload.name.trim().slice(0, 80) : "",
    picture: typeof payload.picture === "string" ? payload.picture.trim() : "",
  };
}
