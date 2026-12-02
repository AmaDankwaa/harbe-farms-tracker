import { useState, type ChangeEvent } from "react";
import type { FarmProfile } from "../types";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read that file."));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

/** Shrink an uploaded logo so it fits comfortably in browser storage. */
async function shrinkLogo(file: File): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("That image could not be loaded."));
    element.src = dataUrl;
  });
  const max = 320;
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx || image.width === 0 || image.height === 0) return dataUrl;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "F";
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

type Props = {
  farm: FarmProfile;
  onUpdateFarm: (patch: Partial<FarmProfile>) => void;
  /** Card heading; both the sales and expenses screens use this card. */
  title?: string;
  note?: string;
};

/**
 * One place for the farm's own details and logo. Receipts, statements, invoices
 * and the app header all read the profile saved here.
 */
export default function FarmProfileCard({
  farm,
  onUpdateFarm,
  title = "Farm details & logo",
  note = "Your farm name, contact details and logo appear in the app header and on every printed or downloaded receipt.",
}: Props) {
  const [logoNote, setLogoNote] = useState("");

  async function handleLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clear the input so picking the same file again still fires a change.
    event.target.value = "";
    if (!file) return;
    setLogoNote("");
    if (!file.type.startsWith("image/")) {
      setLogoNote("Choose an image file (PNG, JPG or SVG).");
      return;
    }
    try {
      const logo = await shrinkLogo(file);
      onUpdateFarm({ logo });
      setLogoNote("Logo saved — it now appears on every receipt.");
    } catch {
      setLogoNote("That image could not be used. Try a different file.");
    }
  }

  return (
    <article className="card farm-profile-card">
      <div className="card-head">
        <h3>{title}</h3>
        <span className="card-kicker">Profile &amp; receipts</span>
      </div>
      <p className="field-hint field-hint--block">{note}</p>

      <details className="farm-profile" open>
        <summary>
          <span className="logo-preview logo-preview--small">
            {farm.logo ? <img src={farm.logo} alt="" /> : initials(farm.name)}
          </span>
          <span>Farm logo &amp; header</span>
        </summary>
        <div className="farm-profile-body">
          <div>
            <div className="logo-preview">
              {farm.logo ? <img src={farm.logo} alt={`${farm.name} logo`} /> : initials(farm.name)}
            </div>
            <div className="logo-actions">
              <label className="button-ghost" htmlFor="farm-logo-input">
                {farm.logo ? "Replace logo" : "Upload logo"}
              </label>
              {farm.logo ? (
                <button
                  type="button"
                  className="link-button link-button--danger"
                  onClick={() => {
                    onUpdateFarm({ logo: null });
                    setLogoNote("Logo removed — receipts use the placeholder mark.");
                  }}
                >
                  Remove
                </button>
              ) : null}
            </div>
            <input
              id="farm-logo-input"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => void handleLogo(event)}
            />
            {logoNote ? (
              <p className="field-hint" role="status">
                {logoNote}
              </p>
            ) : (
              <p className="field-hint">PNG, JPG or SVG. A placeholder is used until you upload one.</p>
            )}
          </div>

          <div className="farm-fields">
            <div className="field">
              <div className="field-label">
                <label htmlFor="farm-name">Farm name</label>
              </div>
              <input
                id="farm-name"
                type="text"
                className="text-input"
                value={farm.name}
                placeholder="Your farm name"
                onChange={(event) => onUpdateFarm({ name: event.target.value })}
              />
            </div>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="farm-phone">Phone / contact</label>
                </div>
                <input
                  id="farm-phone"
                  type="tel"
                  className="text-input"
                  value={farm.phone}
                  placeholder="e.g. 024 555 0100"
                  onChange={(event) => onUpdateFarm({ phone: event.target.value })}
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="farm-email">Email</label>
                </div>
                <input
                  id="farm-email"
                  type="email"
                  className="text-input"
                  value={farm.email}
                  placeholder="e.g. orders@farm.com"
                  onChange={(event) => onUpdateFarm({ email: event.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="farm-location">Location / address</label>
              </div>
              <input
                id="farm-location"
                type="text"
                className="text-input"
                value={farm.location}
                placeholder="e.g. Takoradi, Western Region"
                onChange={(event) => onUpdateFarm({ location: event.target.value })}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="farm-details">Header line / receipt footer</label>
                <span className="field-hint">Optional</span>
              </div>
              <input
                id="farm-details"
                type="text"
                className="text-input"
                value={farm.details}
                placeholder="e.g. Fresh greens daily"
                onChange={(event) => onUpdateFarm({ details: event.target.value })}
              />
            </div>
          </div>
        </div>
      </details>
    </article>
  );
}
