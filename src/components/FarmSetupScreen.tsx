import { useState, type FormEvent } from "react";
import { completeFarmSetup, type AuthSession, type AuthUser } from "../auth";
import type { FarmProfile } from "../types";

type Props = {
  session: AuthSession;
  farm: FarmProfile;
  onSaveFarm: (patch: Partial<FarmProfile>) => void;
  onDone: (session: AuthSession, user: AuthUser) => void;
  onSignOut: () => void;
};

/**
 * First screen after a farm owner signs in with Google: the profile Google
 * does not know — the farm itself. Nobody lands on an empty dashboard.
 */
export default function FarmSetupScreen({ session, farm, onSaveFarm, onDone, onSignOut }: Props) {
  const [name, setName] = useState(farm.name);
  const [location, setLocation] = useState(farm.location);
  const [phone, setPhone] = useState(farm.phone);
  const [email, setEmail] = useState(farm.email);
  const [details, setDetails] = useState(farm.details);
  const [logo, setLogo] = useState<string | null>(farm.logo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pickLogo(file: File | null) {
    if (!file) return;
    if (file.size > 400_000) {
      setError("Choose a logo under 400 KB so it stays light enough to sync.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setLogo(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (name.trim().length < 2) {
      setError("Enter your farm's name.");
      return;
    }
    setBusy(true);
    try {
      onSaveFarm({
        name: name.trim(),
        location: location.trim(),
        phone: phone.trim(),
        email: email.trim(),
        details: details.trim(),
        logo,
      });
      const user = await completeFarmSetup(session.token);
      onDone({ ...session, user }, user);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the farm profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page auth-page--single">
      <main className="auth-main">
        <div className="auth-card auth-card--wide">
          <div className="farm-setup-head">
            {session.user.picture ? (
              <img className="farm-setup-photo" src={session.user.picture} alt="" />
            ) : (
              <span className="brand-mark" aria-hidden="true">
                HF
              </span>
            )}
            <div>
              <p className="auth-eyebrow">Welcome, {session.user.name.split(" ")[0]}</p>
              <h2>Set up your farm profile</h2>
            </div>
          </div>
          <p className="auth-lead">
            {session.user.email ? `${session.user.email} is signed in as the Farm Owner. ` : ""}
            Add the farm's details and we'll open your workspace — every record you capture stays
            yours.
          </p>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className="auth-field">
              <span>Farm name</span>
              <input
                type="text"
                className="text-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Harbe Farms"
                autoComplete="organization"
                required
              />
            </label>

            <div className="field-row">
              <label className="auth-field">
                <span>Location</span>
                <input
                  type="text"
                  className="text-input"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="e.g. Accra, Ghana"
                />
              </label>
              <label className="auth-field">
                <span>Phone / WhatsApp</span>
                <input
                  type="tel"
                  className="text-input"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="e.g. 0244 123 456"
                  inputMode="tel"
                />
              </label>
            </div>

            <label className="auth-field">
              <span>Farm email</span>
              <input
                type="email"
                className="text-input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="e.g. orders@harbe.com"
                autoComplete="email"
              />
            </label>

            <label className="auth-field">
              <span>What does the farm produce?</span>
              <textarea
                className="text-input text-area"
                rows={2}
                value={details}
                maxLength={240}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="e.g. Hydroponic lettuce and kale, plus a layer flock"
              />
            </label>

            <label className="auth-field">
              <span>Farm logo</span>
              <input
                type="file"
                accept="image/*"
                onChange={(event) => pickLogo(event.target.files?.[0] ?? null)}
              />
              <small>Optional. Shown on the sidebar and branded receipts.</small>
            </label>
            {logo ? (
              <img className="farm-setup-logo" src={logo} alt="Farm logo preview" />
            ) : null}

            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}

            <button type="submit" className="button-primary button-primary--block" disabled={busy}>
              {busy ? "Saving your farm…" : "Save farm & open the workspace"}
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
