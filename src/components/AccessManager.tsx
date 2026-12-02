import { useState, type FormEvent } from "react";
import type { AccountSummary } from "../auth";
import type { Branch, Staff } from "../types";

type Props = {
  staff: Staff[];
  branches: Branch[];
  accounts: AccountSummary[];
  error: string | null;
  onCreate: (input: {
    staffId: string;
    name: string;
    username: string;
    password: string;
  }) => Promise<string | null>;
  onReset: (username: string, password: string) => Promise<string | null>;
  onRemove: (username: string) => Promise<string | null>;
  onRefresh: () => void;
};

function usernameFrom(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "")
    .slice(0, 32);
}

function lastLoginLabel(value: string | null) {
  if (!value) return "Never signed in";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never signed in";
  return `Last in ${date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

/**
 * App sign-ins live beside the staff record but are separate: the record holds
 * the branch and permissions, the sign-in is what the person types on a phone.
 * Admin sets a temporary password, and the person replaces it at first sign-in.
 */
export default function AccessManager({
  staff,
  branches,
  accounts,
  error,
  onCreate,
  onReset,
  onRemove,
  onRefresh,
}: Props) {
  const available = staff.filter(
    (member) => !accounts.some((account) => account.staffId === member.id),
  );
  const [staffId, setStaffId] = useState(available[0]?.id ?? "");
  const [username, setUsername] = useState(
    available[0] ? usernameFrom(available[0].name) : "",
  );
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetUser, setResetUser] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const selected = staff.find((member) => member.id === staffId) ?? null;

  function chooseStaff(id: string) {
    setStaffId(id);
    const member = staff.find((item) => item.id === id);
    if (member) setUsername(usernameFrom(member.name));
    setNotice(null);
    setFormError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    if (!selected) {
      setFormError("Choose the staff member this sign-in belongs to.");
      return;
    }
    if (password.length < 8) {
      setFormError("The temporary password needs at least 8 characters.");
      return;
    }
    setBusy(true);
    const failure = await onCreate({
      staffId: selected.id,
      name: selected.name,
      username: username.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (failure) {
      setFormError(failure);
      return;
    }
    setNotice(`Sign-in created for ${selected.name}. Give them the temporary password to sign in.`);
    setPassword("");
    const next = available.find((member) => member.id !== selected.id);
    setStaffId(next?.id ?? "");
    setUsername(next ? usernameFrom(next.name) : "");
  }

  async function saveReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetUser) return;
    if (resetPassword.length < 8) {
      setResetError("The temporary password needs at least 8 characters.");
      return;
    }
    setResetBusy(true);
    setResetError(null);
    const failure = await onReset(resetUser, resetPassword);
    setResetBusy(false);
    if (failure) {
      setResetError(failure);
      return;
    }
    setNotice(
      `Password reset for ${resetUser}. They must choose a new password at their next sign-in.`,
    );
    setResetUser(null);
    setResetPassword("");
  }

  async function remove(account: AccountSummary) {
    if (
      !window.confirm(
        `Remove the app sign-in for ${account.name}? Their staff record, branch and history stay untouched.`,
      )
    ) {
      return;
    }
    setNotice(null);
    const failure = await onRemove(account.username);
    if (failure) setFormError(failure);
    else setNotice(`${account.username} can no longer sign in.`);
  }

  return (
    <article className="card access-card">
      <div className="card-head">
        <h3>App sign-ins</h3>
        <span className="card-kicker">
          {accounts.length} {accounts.length === 1 ? "login" : "logins"}
        </span>
        <button type="button" className="button-ghost button-ghost--small" onClick={onRefresh}>
          Refresh
        </button>
      </div>

      <p className="access-lead">
        Each person signs in with their own username and password. The staff record supplies their
        branch and feature access; resetting a password here ends their old sessions immediately.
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

      {accounts.length === 0 ? (
        <p className="log-empty log-empty--flush">
          No staff sign-ins yet. The admin account you signed in with is the only one.
        </p>
      ) : (
        <div className="sales-table-wrap">
          <table className="sales-table access-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Username</th>
                <th scope="col">Branch</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => {
                const member = account.staffId
                  ? staff.find((item) => item.id === account.staffId)
                  : null;
                const branch = member
                  ? branches.find((item) => item.id === member.branchId)?.name
                  : null;
                return (
                  <tr key={account.username}>
                    <td>
                      {account.name}
                      <span className="staff-branch-note">
                        {account.role === "admin" ? "Admin" : member?.jobTitle ?? "Staff"}
                        {member ? ` · ${member.id}` : ""}
                      </span>
                    </td>
                    <td>
                      <span className="staff-id">{account.username}</span>
                      <span className="staff-branch-note">{lastLoginLabel(account.lastLoginAt)}</span>
                    </td>
                    <td>{branch ?? (account.role === "admin" ? "All branches" : "—")}</td>
                    <td>
                      {account.mustChangePassword ? (
                        <span className="pending-tag">temporary password</span>
                      ) : (
                        <span className="paid-tag">active</span>
                      )}
                    </td>
                    <td>
                      {resetUser === account.username ? (
                        <form className="access-reset" onSubmit={saveReset}>
                          <input
                            type="password"
                            className="text-input"
                            value={resetPassword}
                            onChange={(event) => setResetPassword(event.target.value)}
                            placeholder="New temporary password"
                            aria-label={`New temporary password for ${account.name}`}
                            autoComplete="new-password"
                            minLength={8}
                          />
                          <button
                            type="submit"
                            className="button-primary button-primary--small"
                            disabled={resetBusy}
                          >
                            {resetBusy ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => {
                              setResetUser(null);
                              setResetPassword("");
                              setResetError(null);
                            }}
                          >
                            Cancel
                          </button>
                          {resetError ? (
                            <span className="access-reset-error" role="alert">
                              {resetError}
                            </span>
                          ) : null}
                        </form>
                      ) : (
                        <div className="table-actions">
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => {
                              setResetUser(account.username);
                              setResetPassword("");
                              setResetError(null);
                              setNotice(null);
                            }}
                          >
                            Reset password
                          </button>
                          <button
                            type="button"
                            className="link-button link-button--danger"
                            onClick={() => void remove(account)}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {available.length > 0 ? (
        <form className="access-form" onSubmit={submit}>
          <h4>Give a staff member a sign-in</h4>
          <div className="access-form-grid">
            <label className="field">
              <span className="field-label">Staff member</span>
              <select
                className="select-input"
                value={staffId}
                onChange={(event) => chooseStaff(event.target.value)}
              >
                {available.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} · {member.jobTitle}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Username</span>
              <input
                type="text"
                className="text-input"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span className="field-label">Temporary password</span>
              <input
                type="password"
                className="text-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                minLength={8}
              />
            </label>
          </div>
          <p className="field-hint">
            {selected
              ? `${selected.name} will see ${branches.find((branch) => branch.id === selected.branchId)?.name ?? "their branch"} and keep the feature switches saved on their staff record.`
              : "Add a staff member first, then create their sign-in here."}
          </p>
          {formError ? (
            <p className="auth-error" role="alert">
              {formError}
            </p>
          ) : null}
          <button type="submit" className="button-primary" disabled={busy || !staffId}>
            {busy ? "Creating sign-in…" : "Create sign-in"}
          </button>
        </form>
      ) : null}
    </article>
  );
}
