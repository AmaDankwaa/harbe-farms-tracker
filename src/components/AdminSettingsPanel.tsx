import { useState, type FormEvent } from "react";
import type { AuthUser } from "../auth";
import { isGoogleConfigured, loadGoogleSetup, saveGoogleSetup } from "../googleAuth";
import GoogleSignInButton from "./GoogleSignInButton";
import {
  MASTER_FARM_LABEL,
  MARKET_TABS,
  PRO_PRICE_LABEL,
  emptyListing,
  type MarketListing,
  type MarketListingKind,
} from "../monetization";

type Props = {
  /** The signed-in owner, whose Google link is managed here. */
  user: AuthUser;
  onLinkGoogle: (credential: string) => Promise<string | null>;
  onUnlinkGoogle: () => Promise<string | null>;
  isProFarm: boolean;
  proUnlockedAt: string | null;
  isMasterFarm: boolean;
  farmName: string;
  listings: MarketListing[];
  onUnlockWithPin: (pin: string) => string | null;
  onPurchasePro: () => Promise<string | null>;
  onRestorePro: () => Promise<string | null>;
  onAddListing: (listing: MarketListing) => void;
  onUpdateListing: (id: string, patch: Partial<MarketListing>) => void;
  onRemoveListing: (id: string) => void;
  onClose: () => void;
};

const CATEGORY_OPTIONS = ["Hydroponics", "Poultry", "Seeds / Equipment"];

/**
 * Admin Settings: the secret Owner Master PIN, the Pro status, and — for the
 * master Harbe admin only — the no-code Marketplace & Sponsor Manager that
 * feeds the public Supplies & Market tab.
 */
export default function AdminSettingsPanel({
  user,
  onLinkGoogle,
  onUnlinkGoogle,
  isProFarm,
  proUnlockedAt,
  isMasterFarm,
  farmName,
  listings,
  onUnlockWithPin,
  onPurchasePro,
  onRestorePro,
  onAddListing,
  onUpdateListing,
  onRemoveListing,
  onClose,
}: Props) {
  const [pin, setPin] = useState("");
  const [pinMessage, setPinMessage] = useState("");
  const [proMessage, setProMessage] = useState("");
  const [proBusy, setProBusy] = useState(false);
  const [tab, setTab] = useState<MarketListingKind>("input");
  const [draft, setDraft] = useState<MarketListing>(() => emptyListing("input"));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMessage, setGoogleMessage] = useState("");
  const [showGoogleLink, setShowGoogleLink] = useState(false);
  const [setup, setSetup] = useState(() => loadGoogleSetup());
  const [setupSaved, setSetupSaved] = useState(false);

  async function linkGoogle(credential: string) {
    setGoogleBusy(true);
    setGoogleMessage("");
    const error = await onLinkGoogle(credential);
    setGoogleBusy(false);
    if (error) setGoogleMessage(error);
    else setGoogleMessage("Google Sign-In is now linked to this account.");
  }

  async function unlinkGoogle() {
    setGoogleBusy(true);
    setGoogleMessage("");
    const error = await onUnlinkGoogle();
    setGoogleBusy(false);
    if (error) setGoogleMessage(error);
    else {
      setShowGoogleLink(false);
      setGoogleMessage("Google Sign-In was removed from this account.");
    }
  }

  function saveSetupConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveGoogleSetup(setup);
    setSetupSaved(true);
  }

  function change(patch: Partial<MarketListing>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function switchTab(kind: MarketListingKind) {
    setTab(kind);
    setEditingId(null);
    setDraft(emptyListing(kind));
    setNotice("");
  }

  function startEdit(listing: MarketListing) {
    setTab(listing.kind);
    setEditingId(listing.id);
    setDraft(listing);
    setNotice("");
  }

  function resetForm() {
    setEditingId(null);
    setDraft(emptyListing(tab));
  }

  function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = onUnlockWithPin(pin);
    if (error) {
      setPinMessage(error);
      return;
    }
    setPin("");
    setPinMessage("Master PIN accepted — Pro is now on for this workspace.");
  }

  async function runPro(restore: boolean) {
    setProBusy(true);
    setProMessage("");
    const error = restore ? await onRestorePro() : await onPurchasePro();
    setProBusy(false);
    if (error) setProMessage(error);
  }

  function pickImage(file: File | null) {
    if (!file) return;
    if (file.size > 400_000) {
      setNotice("Choose an image under 400 KB so it stays light enough to sync.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") change({ imageUrl: reader.result });
    };
    reader.readAsDataURL(file);
  }

  function submitListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim()) return;
    if (editingId) {
      onUpdateListing(editingId, draft);
      setNotice(`Saved “${draft.title.trim()}”.`);
    } else {
      onAddListing({ ...draft, kind: tab });
      setNotice(`Added “${draft.title.trim()}” — it is live on the public tab.`);
    }
    resetForm();
  }

  const items = listings.filter((listing) => listing.kind === tab);
  const isInput = tab === "input";
  const isSponsor = tab === "sponsor";
  const isBuyer = tab === "buyer";

  return (
    <div className="overlay-page" role="dialog" aria-modal="true" aria-label="Admin settings">
      <div className="overlay-page-inner">
        <header className="overlay-head">
          <div>
            <p className="eyebrow">Admin settings · {farmName || "This farm"}</p>
            <h1>Admin Settings</h1>
            <p className="overlay-sub">
              Unlock control, Pro status and the live marketplace listings.
            </p>
          </div>
          <button type="button" className="button-ghost" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="settings-grid">
          <article className="card">
            <div className="card-head">
              <h3>Farm Owner account</h3>
              <span className="chip">{user.role === "admin" ? "Farm Owner" : "Staff"}</span>
            </div>
            <div className="account-profile">
              {user.picture ? (
                <img
                  className="account-profile-photo"
                  src={user.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="avatar" aria-hidden="true">
                  {(user.name.trim()[0] || "F").toUpperCase()}
                </span>
              )}
              <div>
                <strong>{user.name}</strong>
                <span className="field-hint">{user.email || "No email on this account yet"}</span>
                <span className="field-hint">Username: {user.username}</span>
              </div>
            </div>

            <p className="field-hint">
              {user.googleLinked
                ? "Google Sign-In is linked. You can sign in with one tap, and your email password still works."
                : "Link Google Sign-In so this owner can sign in with one tap. It attaches only to the same verified email — never to a duplicate farm."}
            </p>

            {user.googleLinked ? (
              <label className="feature-switch">
                <input
                  type="checkbox"
                  checked
                  disabled={googleBusy}
                  onChange={() => void unlinkGoogle()}
                />
                <span>
                  <strong>Link Google Account</strong>
                  <span className="field-hint">
                    {user.email ? `Linked to ${user.email}` : "Linked to Google"}
                  </span>
                </span>
              </label>
            ) : (
              <div className="stack-form">
                <label className="feature-switch">
                  <input
                    type="checkbox"
                    checked={showGoogleLink}
                    disabled={googleBusy || !onLinkGoogle}
                    onChange={(event) => {
                      setShowGoogleLink(event.target.checked);
                      setGoogleMessage("");
                    }}
                  />
                  <span>
                    <strong>Link Google Account</strong>
                    <span className="field-hint">Attach Google Sign-In to this existing owner.</span>
                  </span>
                </label>
                {showGoogleLink ? (
                  <GoogleSignInButton
                    label="continue"
                    onCredential={linkGoogle}
                    disabled={googleBusy}
                  />
                ) : null}
              </div>
            )}
            {googleMessage ? (
              <p className="save-note" role="status">
                {googleMessage}
              </p>
            ) : null}
            {!user.hasPassword && user.googleLinked ? (
              <p className="field-hint">
                A password can be added later with “Forgot password?” using this email; until then
                keep signing in with Google.
              </p>
            ) : null}
          </article>

          <article className="card">
            <div className="card-head">
              <h3>Workspace Pro status</h3>
              <span className={`chip ${isProFarm ? "chip--pro" : ""}`}>
                {isProFarm ? "Pro unlocked" : "Free tier"}
              </span>
            </div>
            <p className="field-hint">
              {isProFarm
                ? `Every feature is unlocked for this workspace and every teammate who joins it.${
                    proUnlockedAt ? ` Unlocked ${new Date(proUnlockedAt).toLocaleDateString()}.` : ""
                  }`
                : `Free farms keep full daily logging and the Target & Notification Manager. Pro removes ads and unlocks templates, branded PDF receipts and the shareable Box Pickup portal. The detailed PDF farm, poultry and payroll reports are always free — a short video ad unlocks each download.`}
            </p>
            {isProFarm ? (
              <p className="save-note">✓ {isMasterFarm ? `${MASTER_FARM_LABEL} master exemption is active.` : "Pro is active."}</p>
            ) : (
              <div className="stack-actions">
                <button
                  type="button"
                  className="button-primary button-primary--block"
                  disabled={proBusy}
                  onClick={() => void runPro(false)}
                >
                  Unlock Pro Forever ({PRO_PRICE_LABEL})
                </button>
                <button
                  type="button"
                  className="button-ghost button-primary--block"
                  disabled={proBusy}
                  onClick={() => void runPro(true)}
                >
                  Restore Purchase
                </button>
              </div>
            )}
            {proMessage ? (
              <p className="pro-dialog-message" role="alert">
                {proMessage}
              </p>
            ) : null}
          </article>

          <article className="card">
            <div className="card-head">
              <h3>Owner Master PIN</h3>
              <span className="card-kicker">Permanent exemption</span>
            </div>
            <p className="field-hint">
              Enter the secret Owner Master PIN to permanently set this workspace to Pro. It is kept
              out of the public listings and only this admin screen accepts it.
            </p>
            <form className="stack-form" onSubmit={submitPin}>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="master-pin">Master PIN</label>
                </div>
                <input
                  id="master-pin"
                  type="password"
                  className="text-input"
                  value={pin}
                  autoComplete="off"
                  placeholder="Enter the owner PIN"
                  onChange={(event) => {
                    setPin(event.target.value);
                    setPinMessage("");
                  }}
                />
              </div>
              <button
                type="submit"
                className="button-primary button-primary--block"
                disabled={!pin.trim() || isProFarm}
              >
                {isProFarm ? "Pro already unlocked" : "Unlock Pro with Master PIN"}
              </button>
              {pinMessage ? <p className="save-note" role="status">{pinMessage}</p> : null}
            </form>
          </article>

          <article className="card settings-wide">
            <div className="card-head">
              <h3>Google Sign-In &amp; Play Store</h3>
              <span className={`chip ${isGoogleConfigured() ? "chip--pro" : ""}`}>
                {isGoogleConfigured() ? "Web Client ID set" : "Not configured yet"}
              </span>
            </div>
            <p className="field-hint">
              Sign-in uses standard OAuth 2.0 (Google Identity Services on the web, Credential
              Manager in the Play Store build) — never an embedded WebView, which Google blocks.
              The build reads the Web Client ID from <code>VITE_GOOGLE_CLIENT_ID</code>; the server
              needs the same value as <code>GOOGLE_CLIENT_ID</code>.
            </p>
            <form className="stack-form" onSubmit={saveSetupConfig}>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="google-client-id">Web Client ID</label>
                  <span className="field-hint">From Google Cloud Console → Credentials</span>
                </div>
                <input
                  id="google-client-id"
                  type="text"
                  className="text-input"
                  value={setup.webClientId}
                  placeholder="1234567890-abc.apps.googleusercontent.com"
                  spellCheck={false}
                  onChange={(event) => {
                    setSetup((current) => ({ ...current, webClientId: event.target.value }));
                    setSetupSaved(false);
                  }}
                />
              </div>
              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="google-sha1">Android SHA-1 fingerprint</label>
                  </div>
                  <input
                    id="google-sha1"
                    type="text"
                    className="text-input"
                    value={setup.androidSha1}
                    placeholder="AA:BB:CC:…"
                    spellCheck={false}
                    onChange={(event) => {
                      setSetup((current) => ({ ...current, androidSha1: event.target.value }));
                      setSetupSaved(false);
                    }}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="google-sha256">Android SHA-256 fingerprint</label>
                  </div>
                  <input
                    id="google-sha256"
                    type="text"
                    className="text-input"
                    value={setup.androidSha256}
                    placeholder="AA:BB:CC:…"
                    spellCheck={false}
                    onChange={(event) => {
                      setSetup((current) => ({ ...current, androidSha256: event.target.value }));
                      setSetupSaved(false);
                    }}
                  />
                </div>
              </div>
              <p className="field-hint">
                Register the Web client ID here and an Android OAuth client with the app's package
                name plus both fingerprints. These values are kept on this device as a copy-ready
                record; they do not change the published build.
              </p>
              <button type="submit" className="button-primary button-primary--block">
                Save Google configuration
              </button>
              {setupSaved ? (
                <p className="save-note" role="status">
                  Saved on this device. Add the same client ID to the deployment secrets as
                  GOOGLE_CLIENT_ID so the server can verify sign-ins.
                </p>
              ) : null}
            </form>
          </article>
        </div>

        {isMasterFarm ? (
          <section className="market-manager" aria-label="Manage supplies, sponsors and buyers">
            <div className="overlay-head">
              <div>
                <h2>Manage Supplies, Sponsors &amp; Buyers</h2>
                <p className="overlay-sub">
                  Everything active here appears immediately on the public Supplies &amp; Market tab
                  for every Play Store farm.
                </p>
              </div>
              <span className="chip">{listings.filter((item) => item.active).length} live</span>
            </div>

            <div className="targets-sections" role="tablist" aria-label="Listing type">
              {MARKET_TABS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === option.id}
                  className={`targets-section ${tab === option.id ? "targets-section--active" : ""}`}
                  onClick={() => switchTab(option.id)}
                >
                  {option.adminLabel}
                </button>
              ))}
            </div>

            <div className="market-manager-grid">
              <form className="card stack-form" onSubmit={submitListing}>
                <div className="card-head">
                  <h3>{editingId ? "Edit listing" : "+ Add New Listing"}</h3>
                  {editingId ? (
                    <button type="button" className="link-button" onClick={resetForm}>
                      Cancel edit
                    </button>
                  ) : null}
                </div>

                <div className="field">
                  <div className="field-label">
                    <label htmlFor="listing-title">
                      {isBuyer ? "Buyer / company name" : isSponsor ? "Sponsor business name" : "Item title"}
                    </label>
                  </div>
                  <input
                    id="listing-title"
                    type="text"
                    className="text-input"
                    value={draft.title}
                    maxLength={80}
                    placeholder={
                      isBuyer ? "e.g. Kensington Hotel" : isSponsor ? "e.g. Ashanti Feed Mill" : "e.g. HydroGrow Nutrients"
                    }
                    onChange={(event) => change({ title: event.target.value })}
                  />
                </div>

                {isInput ? (
                  <>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="listing-category">Category</label>
                      </div>
                      <select
                        id="listing-category"
                        className="select-input"
                        value={draft.category}
                        onChange={(event) => change({ category: event.target.value })}
                      >
                        <option value="">Choose a category…</option>
                        {CATEGORY_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="listing-promo">Promo code</label>
                        <span className="field-hint">Optional</span>
                      </div>
                      <input
                        id="listing-promo"
                        type="text"
                        className="text-input"
                        value={draft.promoCode}
                        maxLength={24}
                        onChange={(event) => change({ promoCode: event.target.value })}
                      />
                    </div>
                  </>
                ) : null}

                {isSponsor ? (
                  <div className="field-row">
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="listing-region">Region / city</label>
                      </div>
                      <input
                        id="listing-region"
                        type="text"
                        className="text-input"
                        value={draft.region}
                        maxLength={40}
                        onChange={(event) => change({ region: event.target.value })}
                      />
                    </div>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="listing-promo">Offer code</label>
                        <span className="field-hint">Optional</span>
                      </div>
                      <input
                        id="listing-promo"
                        type="text"
                        className="text-input"
                        value={draft.promoCode}
                        maxLength={24}
                        onChange={(event) => change({ promoCode: event.target.value })}
                      />
                    </div>
                  </div>
                ) : null}

                {isBuyer ? (
                  <div className="field-row">
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="listing-crop">Crop / produce needed</label>
                      </div>
                      <input
                        id="listing-crop"
                        type="text"
                        className="text-input"
                        value={draft.crop}
                        maxLength={60}
                        placeholder="e.g. Lettuce, eggs, tomatoes"
                        onChange={(event) => change({ crop: event.target.value })}
                      />
                    </div>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="listing-quantity">Weekly quantity</label>
                      </div>
                      <input
                        id="listing-quantity"
                        type="text"
                        className="text-input"
                        value={draft.weeklyQuantity}
                        maxLength={40}
                        placeholder="e.g. 200 crates"
                        onChange={(event) => change({ weeklyQuantity: event.target.value })}
                      />
                    </div>
                  </div>
                ) : null}

                {isBuyer ? (
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="listing-region">Location</label>
                    </div>
                    <input
                      id="listing-region"
                      type="text"
                      className="text-input"
                      value={draft.region}
                      maxLength={60}
                      onChange={(event) => change({ region: event.target.value })}
                    />
                  </div>
                ) : null}

                <div className="field">
                  <div className="field-label">
                    <label htmlFor="listing-description">
                      {isSponsor ? "Tagline / offer" : isBuyer ? "Buyer note" : "Short description"}
                    </label>
                  </div>
                  <textarea
                    id="listing-description"
                    className="text-input text-area"
                    rows={2}
                    maxLength={200}
                    value={draft.description}
                    placeholder={
                      isSponsor ? "e.g. 10% off Layer Mash this month" : "What should farmers know?"
                    }
                    onChange={(event) => change({ description: event.target.value })}
                  />
                </div>

                <div className="field-row">
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="listing-order">
                        {isBuyer ? "Website / listing link" : "Order link or website"}
                      </label>
                      <span className="field-hint">Optional</span>
                    </div>
                    <input
                      id="listing-order"
                      type="url"
                      className="text-input"
                      value={draft.orderLink}
                      maxLength={300}
                      placeholder="https://"
                      onChange={(event) => change({ orderLink: event.target.value })}
                    />
                  </div>
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="listing-phone">Phone / WhatsApp</label>
                    </div>
                    <input
                      id="listing-phone"
                      type="tel"
                      className="text-input"
                      value={draft.phone}
                      maxLength={30}
                      placeholder="0244 123 456"
                      onChange={(event) => change({ phone: event.target.value })}
                    />
                  </div>
                </div>

                <div className="field">
                  <div className="field-label">
                    <label htmlFor="listing-image">Image URL or upload</label>
                    <span className="field-hint">Optional</span>
                  </div>
                  <input
                    id="listing-image"
                    type="url"
                    className="text-input"
                    value={draft.imageUrl.startsWith("data:") ? "" : draft.imageUrl}
                    maxLength={500}
                    placeholder="https://…"
                    onChange={(event) => change({ imageUrl: event.target.value })}
                  />
                  <input
                    type="file"
                    accept="image/*"
                    className="field-hint"
                    aria-label="Upload a product or sponsor image"
                    onChange={(event) => pickImage(event.target.files?.[0] ?? null)}
                  />
                  {draft.imageUrl ? (
                    <img className="listing-image-preview" src={draft.imageUrl} alt="Listing preview" />
                  ) : null}
                </div>

                <label className="feature-switch">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(event) => change({ active: event.target.checked })}
                  />
                  <span>
                    <strong>Active on the public tab</strong>
                    <span className="field-hint">Turn off to hide without deleting.</span>
                  </span>
                </label>

                <button
                  type="submit"
                  className="button-primary button-primary--block"
                  disabled={!draft.title.trim()}
                >
                  {editingId ? "Save listing" : "Add listing"}
                </button>
                {notice ? <p className="save-note">{notice}</p> : null}
              </form>

              <div className="market-manager-list">
                {items.length === 0 ? (
                  <p className="log-empty">No listings in this tab yet.</p>
                ) : (
                  <ul className="listing-admin-list">
                    {items.map((listing) => (
                      <li key={listing.id} className="listing-admin-item">
                        <div className="listing-admin-main">
                          <strong>{listing.title}</strong>
                          <span className="task-item-meta">
                            {[listing.category, listing.region, listing.crop]
                              .filter(Boolean)
                              .join(" · ") || "No category"}
                            {listing.phone ? ` · ${listing.phone}` : ""}
                          </span>
                          {listing.description ? (
                            <span className="task-item-message">{listing.description}</span>
                          ) : null}
                        </div>
                        <div className="listing-admin-actions">
                          <span className={`chip ${listing.active ? "chip--pro" : ""}`}>
                            {listing.active ? "Active" : "Hidden"}
                          </span>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => onUpdateListing(listing.id, { active: !listing.active })}
                          >
                            {listing.active ? "Hide" : "Activate"}
                          </button>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => startEdit(listing)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="link-button link-button--danger"
                            onClick={() => onRemoveListing(listing.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        ) : (
          <p className="field-hint">
            Supplies &amp; Market listings are managed only from the {MASTER_FARM_LABEL} master
            admin account.
          </p>
        )}
      </div>
    </div>
  );
}
