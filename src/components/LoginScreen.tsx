import { useEffect, useState, type FormEvent } from "react";
import {
  authStatus,
  changePassword,
  recoverOwnerAccess,
  requestPasswordReset,
  resetPasswordWithCode,
  setupAdmin,
  signIn,
  signInWithGoogle,
  type AuthSession,
  type AuthUser,
  type ResetLookup,
} from "../auth";
import GoogleSignInButton from "./GoogleSignInButton";
import { joinFarm } from "../invites";

type LoginProps = {
  onSignedIn: (session: AuthSession) => void;
};

type Phase = "checking" | "setup" | "login" | "join" | "recover" | "forgot";

function BrandPanel() {
  return (
    <aside className="auth-brand">
      <div className="auth-brand-top">
        <span className="brand-mark brand-mark--large" aria-hidden="true">
          HF
        </span>
        <div>
          <p className="auth-brand-name">Farm operations</p>
          <p className="auth-brand-sub">Farm operations</p>
        </div>
      </div>
      <div className="auth-brand-copy">
        <p className="auth-eyebrow">Hydroponics · Poultry · Fish farm</p>
        <h1>Every record, on every device.</h1>
        <p>
          Sign in to choose your farm, then capture planting, sales and expenses offline. Tap
          Sync when the signal returns and the whole team sees the same records.
        </p>
      </div>
      <ul className="auth-brand-points">
        <li>Offline-first records</li>
        <li>One join code per staff member</li>
        <li>Admin password resets</li>
      </ul>
    </aside>
  );
}

/**
 * First screen of the app. It asks the server whether the farm has an admin: a
 * brand-new farm gets the one-time setup form, everyone else signs in or joins
 * with the single-use code their owner sent them.
 */
export default function LoginScreen({ onSignedIn }: LoginProps) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [hasAdmin, setHasAdmin] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [joinPhone, setJoinPhone] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [recoverPin, setRecoverPin] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    setPhase("checking");
    setCheckError(null);
    try {
      const status = await authStatus();
      setHasAdmin(status.hasAdmin);
      setPhase(status.hasAdmin ? "login" : "setup");
    } catch (caught) {
      setCheckError(
        caught instanceof Error
          ? caught.message
          : "Cannot reach the sign-in service.",
      );
      setPhase("login");
    }
  }

  useEffect(() => {
    void check();
  }, []);

  function switchMode(next: Phase) {
    setPhase(next);
    setError(null);
    setPassword("");
    setConfirm("");
    setJoinPassword("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);

    if (phase === "setup") {
      if (name.trim().length < 2) {
        setError("Enter the admin's full name.");
        return;
      }
      if (password.length < 8) {
        setError("Use a password of at least 8 characters.");
        return;
      }
      if (password !== confirm) {
        setError("The two passwords do not match.");
        return;
      }
    }

    if (phase === "join") {
      if (joinPhone.replace(/\D/g, "").length < 7) {
        setError("Enter the phone number your owner saved for you.");
        return;
      }
      if (joinCode.trim().length < 4) {
        setError("Enter the join code your owner sent you.");
        return;
      }
      if (joinPassword.length < 8) {
        setError("Choose a password of at least 8 characters.");
        return;
      }
    }

    if (phase === "recover") {
      if (!recoverPin.trim()) {
        setError("Enter the Owner Master PIN.");
        return;
      }
      if (name.trim().length < 2) {
        setError("Enter the owner's full name.");
        return;
      }
      if (password.length < 8) {
        setError("Use a password of at least 8 characters.");
        return;
      }
      if (password !== confirm) {
        setError("The two passwords do not match.");
        return;
      }
    }

    setBusy(true);
    try {
      const session =
        phase === "join"
          ? await joinFarm({
              phone: joinPhone.trim(),
              code: joinCode.trim(),
              password: joinPassword,
            })
          : phase === "setup"
            ? await setupAdmin({ name: name.trim(), username: login.trim().toLowerCase(), password })
            : phase === "recover"
              ? await recoverOwnerAccess({
                  pin: recoverPin.trim(),
                  name: name.trim(),
                  username: login.trim().toLowerCase(),
                  password,
                })
              : await signIn(login.trim().toLowerCase(), password);
      onSignedIn(session);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  /** A Google ID token from the web button or the native Credential Manager. */
  async function handleGoogle(credential: string) {
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await signInWithGoogle(credential));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  const heading =
    phase === "setup"
      ? "Create a new farm"
      : phase === "join"
        ? "Join an existing farm"
        : phase === "recover"
          ? "Recover owner access"
          : phase === "forgot"
            ? "Reset your password"
            : "Sign in to your farm";

  return (
    <div className="auth-page">
      <BrandPanel />
      <main className="auth-main">
        <div className="auth-card">
          <span className="brand-mark auth-mobile-mark" aria-hidden="true">
            HF
          </span>
          <p className="auth-eyebrow">
            {phase === "setup"
              ? "New owner"
              : phase === "join"
                ? "New staff member"
                : phase === "recover"
                  ? "Locked out"
                  : phase === "forgot"
                    ? "No password needed if you use Google"
                    : "Welcome back"}
          </p>
          <h2>{heading}</h2>
          <p className="auth-lead">
            {phase === "setup"
              ? hasAdmin
                ? "This installation already belongs to a farm. To run a brand-new farm, install the app for that farm — otherwise ask your owner for a join code."
                : "This first account is the Founder/Owner admin. You can add staff with single-use join codes once you are inside."
              : phase === "join"
                ? "Enter the phone number and the single-use join code your farm owner sent you, then choose your own password."
                : phase === "recover"
                  ? "Enter the Owner Master PIN, then choose the owner username and a new password. This reopens the admin sign-in; staff accounts are left alone."
                  : phase === "forgot"
                    ? "Enter the email on your farm account. We check how it signs in first, so you are never sent a reset link that cannot help you."
                    : "Use the username (or the phone number for a staff sign-in) and password your farm chose when this account was created. The Master PIN is not a sign-in."}
          </p>

          {phase === "login" && checkError ? (
            <p className="auth-required-note" role="note">
              No sign-in can succeed until the account service answers. If you are the owner, recover
              with the Master PIN below — otherwise this deployment still has the old server build and
              needs updating.
            </p>
          ) : null}

          {phase === "checking" ? (
            <p className="auth-status" role="status">
              Checking this farm's sign-in…
            </p>
          ) : phase === "forgot" ? (
            <ForgotPasswordPanel
              onSignedIn={onSignedIn}
              onBack={() => switchMode("login")}
            />
          ) : (
            <>
              <nav className="auth-modes" aria-label="Welcome options">
                <button
                  type="button"
                  className={`auth-mode ${phase === "setup" ? "is-active" : ""}`}
                  aria-pressed={phase === "setup"}
                  onClick={() => switchMode("setup")}
                >
                  <strong>Create a New Farm</strong>
                  <span>I am the owner</span>
                </button>
                <button
                  type="button"
                  className={`auth-mode ${phase === "join" ? "is-active" : ""}`}
                  aria-pressed={phase === "join"}
                  onClick={() => switchMode("join")}
                >
                  <strong>Join Existing Farm</strong>
                  <span>I have a join code</span>
                </button>
                <button
                  type="button"
                  className={`auth-mode ${phase === "login" ? "is-active" : ""}`}
                  aria-pressed={phase === "login"}
                  onClick={() => switchMode("login")}
                >
                  <strong>Sign in</strong>
                  <span>I already joined</span>
                </button>
              </nav>

              {phase === "login" || phase === "setup" ? (
                <div className="auth-google">
                  <GoogleSignInButton
                    label={phase === "login" ? "signin" : "continue"}
                    onCredential={handleGoogle}
                    disabled={busy}
                  />
                  <div className="auth-divider">
                    <span>
                      {phase === "login"
                        ? "or use your username / phone & password"
                        : "or create an owner account with a password"}
                    </span>
                  </div>
                </div>
              ) : null}

              <form className="auth-form" onSubmit={submit} noValidate>
                {checkError ? (
                  <div className="auth-alert" role="alert">
                    <p>{checkError}</p>
                    <button type="button" className="button-ghost button-ghost--small" onClick={() => void check()}>
                      Try again
                    </button>
                  </div>
                ) : null}

                {phase === "recover" ? (
                  <label className="auth-field">
                    <span>Owner Master PIN</span>
                    <input
                      type="password"
                      className="text-input"
                      value={recoverPin}
                      onChange={(event) => setRecoverPin(event.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="The secret owner PIN"
                      required
                    />
                    <small>The PIN you use in Settings → Owner Master PIN.</small>
                  </label>
                ) : null}

                {phase === "setup" || phase === "recover" ? (
                  <label className="auth-field">
                    <span>Full name</span>
                    <input
                      type="text"
                      className="text-input"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                      placeholder="e.g. Kwame Mensah"
                      required
                    />
                  </label>
                ) : null}

                {phase === "join" ? (
                  <>
                    <label className="auth-field">
                      <span>Phone number</span>
                      <input
                        type="tel"
                        className="text-input"
                        value={joinPhone}
                        onChange={(event) => setJoinPhone(event.target.value)}
                        autoComplete="tel"
                        inputMode="tel"
                        placeholder="e.g. 0244 123 456"
                        required
                      />
                      <small>Use the number your farm owner saved for you.</small>
                    </label>
                    <label className="auth-field">
                      <span>Join code</span>
                      <input
                        type="text"
                        className="text-input"
                        value={joinCode}
                        onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                        autoCapitalize="characters"
                        autoComplete="one-time-code"
                        spellCheck={false}
                        maxLength={12}
                        placeholder="FRM-8492"
                        required
                      />
                      <small>Single-use code from your owner, e.g. FRM-8492.</small>
                    </label>
                  </>
                ) : (
                  <label className="auth-field">
                    <span>
                      {phase === "login"
                        ? "Phone number or username"
                        : phase === "recover"
                          ? "Owner username"
                          : "Username"}
                    </span>
                    <input
                      type="text"
                      className="text-input"
                      value={login}
                      onChange={(event) => setLogin(event.target.value)}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder={phase === "login" ? "e.g. 0244123456" : "e.g. ama.mensah"}
                      required
                    />
                    {phase === "setup" || phase === "recover" ? (
                      <small>Lowercase letters, numbers, dots, dashes or underscores.</small>
                    ) : null}
                  </label>
                )}

                <label className="auth-field">
                  <span>
                    {phase === "join"
                      ? "Choose your password"
                      : phase === "recover"
                        ? "New password"
                        : "Password"}
                  </span>
                  <div className="auth-password">
                    <input
                      type={showPassword ? "text" : "password"}
                      className="text-input"
                      value={phase === "join" ? joinPassword : password}
                      onChange={(event) =>
                        phase === "join"
                          ? setJoinPassword(event.target.value)
                          : setPassword(event.target.value)
                      }
                      autoComplete={phase === "login" ? "current-password" : "new-password"}
                      required
                    />
                    <button
                      type="button"
                      className="auth-show"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  {phase === "join" ? <small>At least 8 characters, known only to you.</small> : null}
                  {phase === "login" ? (
                    <button
                      type="button"
                      className="link-button auth-forgot-link"
                      onClick={() => switchMode("forgot")}
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </label>

                {phase === "setup" || phase === "recover" ? (
                  <label className="auth-field">
                    <span>Confirm password</span>
                    <input
                      type={showPassword ? "text" : "password"}
                      className="text-input"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      autoComplete="new-password"
                      required
                    />
                  </label>
                ) : null}

                {error ? (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                ) : null}

                <button type="submit" className="button-primary button-primary--block" disabled={busy}>
                  {busy
                    ? phase === "setup"
                      ? "Creating farm…"
                      : phase === "join"
                        ? "Joining farm…"
                        : "Signing in…"
                    : phase === "setup"
                      ? hasAdmin
                        ? "Create farm here"
                        : "Create admin & open the farm"
                      : phase === "join"
                        ? "Join the farm"
                        : phase === "recover"
                          ? "Recover access"
                          : "Sign in"}
                </button>
              </form>
            </>
          )}

          {phase !== "checking" ? (
            <div className="auth-foot">
              {phase === "login" ? (
                <>
                  <p>
                    Forgot your password? Ask the owner to reset it under{" "}
                    <strong>Salaries &amp; team → App sign-ins</strong>.
                  </p>
                  <p>
                    New staff member?{" "}
                    <button type="button" className="link-button" onClick={() => switchMode("join")}>
                      Join with your code
                    </button>
                  </p>
                  <p>
                    Owner locked out?{" "}
                    <button type="button" className="link-button" onClick={() => switchMode("recover")}>
                      Recover access with the Master PIN
                    </button>
                  </p>
                </>
              ) : phase === "join" ? (
                <p>
                  Already joined?{" "}
                  <button type="button" className="link-button" onClick={() => switchMode("login")}>
                    Sign in
                  </button>
                </p>
              ) : phase === "recover" ? (
                <p>
                  Remembered your details?{" "}
                  <button type="button" className="link-button" onClick={() => switchMode("login")}>
                    Back to sign in
                  </button>
                </p>
              ) : phase === "forgot" ? (
                <p>
                  Changed your mind?{" "}
                  <button type="button" className="link-button" onClick={() => switchMode("login")}>
                    Back to sign in
                  </button>
                </p>
              ) : (
                <p>
                  Already set up?{" "}
                  <button type="button" className="link-button" onClick={() => switchMode("login")}>
                    Sign in
                  </button>
                </p>
              )}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

type ChangeProps = {
  session: AuthSession;
  onChanged: (session: AuthSession) => void;
  onSignOut: () => void;
};

/** Shown after an admin-issued temporary password, before the farm opens. */
export function PasswordChangeScreen({ session, onChanged, onSignOut }: ChangeProps) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const user: AuthUser = await changePassword(session.token, password);
      onChanged({ ...session, user });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page auth-page--single">
      <main className="auth-main">
        <div className="auth-card">
          <span className="brand-mark" aria-hidden="true">
            HF
          </span>
          <p className="auth-eyebrow">One more step</p>
          <h2>Choose your own password</h2>
          <p className="auth-lead">
            {session.user.name}, the admin gave you a temporary password. Replace it with one only
            you know.
          </p>
          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="auth-field">
              <span>New password</span>
              <div className="auth-password">
                <input
                  type={show ? "text" : "password"}
                  className="text-input"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="auth-show"
                  onClick={() => setShow((current) => !current)}
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
            </label>
            <label className="auth-field">
              <span>Confirm new password</span>
              <input
                type={show ? "text" : "password"}
                className="text-input"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className="button-primary button-primary--block" disabled={busy}>
              {busy ? "Saving…" : "Save password & continue"}
            </button>
            <button type="button" className="button-ghost" onClick={onSignOut}>
              Sign out instead
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

/**
 * Forgot password. It checks the account's provider before sending anything:
 * a Google-only account gets a Google button, a password account gets a 6-digit
 * code to use inside the app, and an unknown email is told plainly.
 */
function ForgotPasswordPanel({
  onSignedIn,
  onBack,
}: {
  onSignedIn: (session: AuthSession) => void;
  onBack: () => void;
}) {
  const [email, setEmail] = useState("");
  const [lookup, setLookup] = useState<ResetLookup | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setNotice("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter the email address on your farm account.");
      return;
    }
    setBusy(true);
    try {
      const result = await requestPasswordReset(email.trim().toLowerCase());
      setLookup(result);
      if (result.devCode) setCode(result.devCode);
      if (result.message) setNotice(result.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not check that email.");
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (code.replace(/\D/g, "").length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      onSignedIn(
        await resetPasswordWithCode({
          email: email.trim().toLowerCase(),
          code,
          newPassword: password,
        }),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reset the password.");
    } finally {
      setBusy(false);
    }
  }

  async function google(credential: string) {
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await signInWithGoogle(credential));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  if (lookup?.provider === "google") {
    return (
      <div className="auth-form auth-reset">
        <div className="auth-alert auth-alert--google" role="alert">
          <p>
            <strong>This farm account uses Google Sign-In.</strong> Tap Continue with Google on
            the login screen to sign in instantly — no password needed.
          </p>
          <GoogleSignInButton label="signin" onCredential={google} disabled={busy} />
        </div>
        <button type="button" className="button-ghost button-primary--block" onClick={onBack}>
          Back to sign in
        </button>
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (lookup?.provider === "none") {
    return (
      <div className="auth-form auth-reset">
        <div className="auth-alert" role="alert">
          <p>
            No farm account uses <strong>{email.trim()}</strong>. Check the spelling, or create the
            farm if this is your first time.
          </p>
        </div>
        <button type="button" className="button-ghost button-primary--block" onClick={onBack}>
          Back to sign in
        </button>
      </div>
    );
  }

  if (lookup?.provider === "password") {
    return (
      <form className="auth-form" onSubmit={reset} noValidate>
        <p className="auth-lead auth-lead--tight">
          We sent a 6-digit code to <strong>{email.trim()}</strong>. It works for 15 minutes and
          resets the password right here in the app — no browser needed.
        </p>
        {notice ? (
          <p className="auth-required-note" role="status">
            {notice}
          </p>
        ) : null}
        <label className="auth-field">
          <span>6-digit code</span>
          <input
            type="text"
            className="text-input auth-code-input"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            required
          />
        </label>
        <label className="auth-field">
          <span>New password</span>
          <div className="auth-password">
            <input
              type={show ? "text" : "password"}
              className="text-input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
            <button
              type="button"
              className="auth-show"
              onClick={() => setShow((current) => !current)}
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        <label className="auth-field">
          <span>Confirm new password</span>
          <input
            type={show ? "text" : "password"}
            className="text-input"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            required
          />
        </label>
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="button-primary button-primary--block" disabled={busy}>
          {busy ? "Resetting…" : "Reset password & sign in"}
        </button>
        <button type="button" className="button-ghost" onClick={onBack}>
          Back to sign in
        </button>
      </form>
    );
  }

  return (
    <form className="auth-form" onSubmit={check} noValidate>
      <label className="auth-field">
        <span>Email address</span>
        <input
          type="email"
          className="text-input"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          required
        />
        <small>Use the email on the farm account you are trying to open.</small>
      </label>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="button-primary button-primary--block" disabled={busy}>
        {busy ? "Checking…" : "Continue"}
      </button>
      <button type="button" className="button-ghost" onClick={onBack}>
        Back to sign in
      </button>
    </form>
  );
}
