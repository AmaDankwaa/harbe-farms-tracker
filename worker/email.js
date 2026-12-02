/**
 * Password-reset email delivery.
 *
 * A 6-digit code is sent through Resend's HTTP API (no SDK, no dependency).
 * Configure RESEND_API_KEY and MAIL_FROM on the deployment; until then the
 * server reports that email is not set up instead of pretending a code was
 * sent. The local dev server prints the code to its log so the flow can be
 * tested without a provider.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function resetBody({ code, farmName, expiresMinutes }) {
  const farm = farmName && farmName.trim() ? farmName.trim() : "your farm";
  return [
    `Your ${farm} password reset code is ${code}`,
    "",
    `Enter it in the app within ${expiresMinutes} minutes to choose a new password.`,
    "If you did not ask for a reset, you can ignore this email — your password has not changed.",
  ].join("\n");
}

export async function sendPasswordResetCode({ apiKey, from, to, code, farmName, expiresMinutes = 15 }) {
  if (!apiKey) return { sent: false, reason: "not-configured" };

  const sender = (from && from.trim()) || "Harbe Farms <onboarding@resend.dev>";
  let response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: sender,
        to: [to],
        subject: `Your ${farmName && farmName.trim() ? farmName.trim() : "farm"} password reset code`,
        text: resetBody({ code, farmName, expiresMinutes }),
      }),
    });
  } catch {
    return { sent: false, reason: "network" };
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return { sent: false, reason: `provider ${response.status}`, detail: detail.slice(0, 200) };
  }
  return { sent: true };
}
