import { useState } from "react";
import type { BoxPickup } from "../pickups";

type Props = {
  pickups: BoxPickup[];
  error: string | null;
  busyId: string | null;
  shareUrl: string;
  proUnlocked: boolean;
  onUnlock: () => void;
  onComplete: (pickup: BoxPickup) => void;
  onRefresh: () => void;
};

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Pending supplier availability with a tick-box that books the boxes into stock. */
export default function BoxPickupsTracker({
  pickups,
  error,
  busyId,
  shareUrl,
  proUnlocked,
  onUnlock,
  onComplete,
  onRefresh,
}: Props) {
  const [shareNote, setShareNote] = useState<string | null>(null);
  const pending = pickups.filter((pickup) => pickup.status === "pending");
  const completed = pickups
    .filter((pickup) => pickup.status === "picked-up")
    .slice(0, 5);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNote("Link copied — send it to your facilities.");
    } catch {
      setShareNote("Copy the link above and send it to your facilities.");
    }
  }

  return (
    <article className="card dash-card dash-card--wide box-pickups" aria-labelledby="box-pickups-title">
      <div className="card-head">
        <h3 id="box-pickups-title">Box pickups</h3>
        <span className="card-kicker">
          {pending.length === 0
            ? "Nothing waiting"
            : `${pending.length} awaiting pick-up`}
        </span>
      </div>

      {proUnlocked ? (
        <div className="pickup-share">
          <div>
            <span className="summary-label">Supplier link</span>
            <code className="pickup-share-link">{shareUrl}</code>
          </div>
          <div className="pickup-share-actions">
            <button type="button" className="button-ghost button-ghost--small" onClick={copyLink}>
              Copy link
            </button>
            <button type="button" className="link-button" onClick={onRefresh}>
              Refresh
            </button>
          </div>
        </div>
      ) : (
        <div className="pro-inline-lock">
          <div>
            <strong>Shareable Box Pickup Portal</strong>
            <span className="field-hint">
              Send facilities a public link to report boxes ready for collection — a Pro feature.
            </span>
          </div>
          <button type="button" className="button-primary button-primary--small" onClick={onUnlock}>
            Unlock Pro
          </button>
        </div>
      )}
      {shareNote ? <p className="field-hint">{shareNote}</p> : null}
      {error ? (
        <p className="field-hint pickup-error" role="alert">
          {error}
        </p>
      ) : null}

      {pending.length === 0 ? (
        <p className="log-empty log-empty--flush">
          No boxes reported yet. Facilities use the link above to send availability.
        </p>
      ) : (
        <ul className="pickup-list">
          {pending.map((pickup) => (
            <li key={pickup.id} className="pickup-item">
              <label className="pickup-check">
                <input
                  type="checkbox"
                  checked={false}
                  disabled={busyId === pickup.id}
                  onChange={() => onComplete(pickup)}
                  aria-label={`Mark ${pickup.facilityName} pick-up as collected`}
                />
                <span className="pickup-check-box" aria-hidden="true" />
              </label>
              <div className="pickup-item-body">
                <div className="pickup-item-head">
                  <strong>{pickup.facilityName}</strong>
                  <span className="pickup-quantity">
                    {pickup.quantity} {pickup.quantity === 1 ? "box" : "boxes"}
                  </span>
                </div>
                <span className="pickup-meta">Submitted {when(pickup.submittedAt)}</span>
                {pickup.notes ? <p className="pickup-notes">{pickup.notes}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {completed.length > 0 ? (
        <>
          <p className="nav-group-label pickup-completed-label">Recently collected</p>
          <ul className="pickup-list pickup-list--done">
            {completed.map((pickup) => (
              <li key={pickup.id} className="pickup-item">
                <label className="pickup-check">
                  <input type="checkbox" checked readOnly aria-label="Collected" />
                  <span className="pickup-check-box" aria-hidden="true" />
                </label>
                <div className="pickup-item-body">
                  <div className="pickup-item-head">
                    <strong>{pickup.facilityName}</strong>
                    <span className="pickup-quantity">
                      {pickup.quantity} {pickup.quantity === 1 ? "box" : "boxes"}
                    </span>
                  </div>
                  <span className="pickup-meta">
                    {pickup.pickedUpAt ? `Collected ${when(pickup.pickedUpAt)}` : "Collected"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </article>
  );
}
