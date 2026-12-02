import { useState, type FormEvent } from "react";
import {
  STAFF_ROLES,
  formatPhone,
  inviteMessage,
  smsLink,
  whatsappLink,
  type StaffInvite,
} from "../invites";

type Props = {
  farmName: string;
  invites: StaffInvite[];
  error: string | null;
  busy: boolean;
  onCreate: (input: { name: string; phone: string; role: string }) => Promise<string | null>;
  onRefresh: () => void;
};

function lastActivity(invite: StaffInvite) {
  const value = invite.status === "claimed" ? invite.claimedAt : invite.createdAt;
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * "Add Staff Member" for the owner: saving a name, phone number and role asks
 * the server for a unique single-use join code. The code is then copied or sent
 * to the worker's phone; claiming it links them to this farm with that role.
 */
export default function StaffInvites({ farmName, invites, error, busy, onCreate, onRefresh }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState(STAFF_ROLES[0]?.id ?? "Attendant");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const pending = invites.filter((invite) => invite.status === "pending");
  const claimed = invites.filter((invite) => invite.status === "claimed");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    if (name.trim().length < 2) {
      setFormError("Enter the staff member's name.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 7) {
      setFormError("Enter a phone number with at least 7 digits.");
      return;
    }
    const failure = await onCreate({ name: name.trim(), phone: phone.trim(), role });
    if (failure) {
      setFormError(failure);
      return;
    }
    setNotice(`Join code created for ${name.trim()}. Copy it or send it to their phone.`);
    setName("");
    setPhone("");
  }

  async function copyCode(invite: StaffInvite) {
    try {
      await navigator.clipboard.writeText(invite.code);
      setCopied(invite.code);
      setNotice(`Join code ${invite.code} copied.`);
    } catch {
      // Clipboard access can be blocked; the prompt still lets the owner copy.
      window.prompt("Copy this join code", invite.code);
    }
  }

  async function sendCode(invite: StaffInvite) {
    const message = inviteMessage(invite, farmName);
    setNotice(null);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `Join ${farmName || "the farm"}`, text: message });
        return;
      } catch (caught) {
        // A dismissed share sheet is not a failure; anything else falls back.
        if (caught instanceof DOMException && caught.name === "AbortError") return;
      }
    }
    window.open(whatsappLink(invite.phone, message), "_blank", "noopener,noreferrer");
  }

  function sendBySms(invite: StaffInvite) {
    window.location.href = smsLink(invite.phone, inviteMessage(invite, farmName));
  }

  return (
    <article className="card access-card staff-invites">
      <div className="card-head">
        <h3>Add staff &amp; generate a join code</h3>
        <span className="card-kicker">
          {pending.length} pending {pending.length === 1 ? "code" : "codes"}
        </span>
        <button type="button" className="button-ghost button-ghost--small" onClick={onRefresh}>
          Refresh
        </button>
      </div>

      <p className="access-lead">
        Save a staff member to get a unique, single-use code linked to this farm and their role. The
        worker taps <strong>Join Existing Farm</strong> on the welcome screen, enters their phone
        number, this code and their own password — then they are on the team with the role you
        chose.
      </p>

      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="save-note" role="status">
          ✓ {notice}
        </p>
      ) : null}

      {pending.length === 0 ? (
        <p className="log-empty log-empty--flush">
          No pending join codes. Add a staff member below to create one.
        </p>
      ) : (
        <ul className="invite-list">
          {pending.map((invite) => (
            <li key={invite.code} className="invite-row">
              <div className="invite-person">
                <strong>{invite.name}</strong>
                <span className="staff-branch-note">
                  {invite.role}
                  {invite.phone ? ` · ${formatPhone(invite.phone)}` : ""}
                  {lastActivity(invite) ? ` · added ${lastActivity(invite)}` : ""}
                </span>
              </div>
              <code className="invite-code">{invite.code}</code>
              <div className="invite-actions">
                <button
                  type="button"
                  className="button-ghost button-ghost--small"
                  onClick={() => void copyCode(invite)}
                >
                  {copied === invite.code ? "Copied" : "Copy code"}
                </button>
                <button
                  type="button"
                  className="button-primary button-primary--small"
                  onClick={() => void sendCode(invite)}
                >
                  Send to phone
                </button>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => sendBySms(invite)}
                >
                  SMS
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {claimed.length > 0 ? (
        <p className="field-hint">
          {claimed.length} {claimed.length === 1 ? "code has" : "codes have"} been claimed and can no
          longer be reused.
        </p>
      ) : null}

      <form className="access-form" onSubmit={submit}>
        <h4>Add staff member</h4>
        <div className="access-form-grid">
          <label className="field">
            <span className="field-label">Staff name</span>
            <input
              type="text"
              className="text-input"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Ama Boateng"
            />
          </label>
          <label className="field">
            <span className="field-label">Phone number</span>
            <input
              type="tel"
              className="text-input"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="e.g. 0244 123 456"
              inputMode="tel"
              autoComplete="tel"
            />
          </label>
          <label className="field">
            <span className="field-label">Assigned role</span>
            <select
              className="select-input"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              {STAFF_ROLES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {formError ? (
          <p className="auth-error" role="alert">
            {formError}
          </p>
        ) : null}

        <button type="submit" className="button-primary" disabled={busy}>
          {busy ? "Generating code…" : "Save staff & generate join code"}
        </button>
      </form>
    </article>
  );
}
