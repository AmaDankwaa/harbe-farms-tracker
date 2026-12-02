import { useMemo, useState, type FormEvent } from "react";
import { farmAccessLabel, type AccountSummary, type FarmAccess } from "../auth";

type Props = {
  accounts: AccountSummary[];
  error: string | null;
  onCreate: (input: {
    name: string;
    username: string;
    password: string;
    farm: FarmAccess;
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

/** Poultry-only sign-ins: a separate team that never sees hydroponics. */
export default function PoultryAccessPanel({
  accounts,
  error,
  onCreate,
  onReset,
  onRemove,
  onRefresh,
}: Props) {
  const poultryAccounts = useMemo(
    () => accounts.filter((account) => account.farm === "poultry"),
    [accounts],
  );
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetUser, setResetUser] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    if (name.trim().length < 2) {
      setFormError("Enter the person's name.");
      return;
    }
    if (username.trim().length < 3) {
      setFormError("Use a username of at least 3 characters.");
      return;
    }
    if (password.length < 8) {
      setFormError("The temporary password needs at least 8 characters.");
      return;
    }
    setBusy(true);
    const failure = await onCreate({
      name: name.trim(),
      username: username.trim().toLowerCase(),
      password,
      farm: "poultry",
    });
    setBusy(false);
    if (failure) {
      setFormError(failure);
      return;
    }
    setNotice(`Poultry sign-in created for ${name.trim()}. Give them the temporary password.`);
    setName("");
    setUsername("");
    setPassword("");
  }

  async function saveReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetUser) return;
    if (resetPassword.length < 8) {
      setFormError("The temporary password needs at least 8 characters.");
      return;
    }
    setBusy(true);
    const failure = await onReset(resetUser, resetPassword);
    setBusy(false);
    if (failure) {
      setFormError(failure);
      return;
    }
    setNotice(`Password reset for ${resetUser}.`);
    setResetUser(null);
    setResetPassword("");
  }

  async function remove(account: AccountSummary) {
    if (!window.confirm(`Remove the poultry sign-in for ${account.name}?`)) return;
    setNotice(null);
    const failure = await onRemove(account.username);
    if (failure) setFormError(failure);
    else setNotice(`${account.username} can no longer sign in.`);
  }

  return (
    <div className="poultry-body">
      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Add a poultry sign-in</h3>
            <span className="card-kicker">Poultry team only</span>
          </div>
          <p className="field-hint field-hint--block">
            These people open the Poultry farm only — they never see hydroponics records. Each
            sign-in keeps its own username and password.
          </p>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-user-name">Full name</label>
              </div>
              <input
                id="poultry-user-name"
                type="text"
                className="text-input"
                value={name}
                maxLength={80}
                placeholder="e.g. Ama Mensah"
                onChange={(event) => {
                  setName(event.target.value);
                  if (!username) setUsername(usernameFrom(event.target.value));
                }}
              />
            </div>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-user-login">Username</label>
                </div>
                <input
                  id="poultry-user-login"
                  type="text"
                  className="text-input"
                  value={username}
                  maxLength={32}
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-user-password">Temporary password</label>
                </div>
                <input
                  id="poultry-user-password"
                  type="password"
                  className="text-input"
                  value={password}
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="At least 8 characters"
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            </div>
            {formError ? (
              <p className="auth-error" role="alert">
                {formError}
              </p>
            ) : null}
            {notice ? (
              <p className="save-note" role="status">
                ✓ {notice}
              </p>
            ) : null}
            <button type="submit" className="button-primary button-primary--block" disabled={busy}>
              {busy ? "Creating sign-in…" : "Create poultry sign-in"}
            </button>
          </form>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Poultry sign-ins</h3>
            <span className="card-kicker">
              {poultryAccounts.length} {poultryAccounts.length === 1 ? "login" : "logins"}
            </span>
            <button type="button" className="button-ghost button-ghost--small" onClick={onRefresh}>
              Refresh
            </button>
          </div>
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          {poultryAccounts.length === 0 ? (
            <p className="log-empty">
              No poultry-only sign-ins yet. The admin account can always open every farm.
            </p>
          ) : (
            <ul className="poultry-log-list">
              {poultryAccounts.map((account) => (
                <li key={account.username} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">
                      {account.name}
                    </span>
                    <span className="poultry-log-count">{account.username}</span>
                    <span className="poultry-log-date">
                      {account.mustChangePassword ? "temporary password" : "active"}
                    </span>
                  </div>
                  {resetUser === account.username ? (
                    <form className="poultry-add-item" onSubmit={saveReset}>
                      <input
                        type="password"
                        className="text-input"
                        value={resetPassword}
                        minLength={8}
                        placeholder="New temporary password"
                        aria-label={`New password for ${account.name}`}
                        onChange={(event) => setResetPassword(event.target.value)}
                      />
                      <button type="submit" className="button-primary button-primary--small" disabled={busy}>
                        Save
                      </button>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          setResetUser(null);
                          setResetPassword("");
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="table-actions">
                      <span className="staff-branch-note">{farmAccessLabel(account.farm)}</span>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          setResetUser(account.username);
                          setResetPassword("");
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
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </div>
  );
}
