import { useEffect, useState } from "react";
import { PRO_PRICE_LABEL } from "../monetization";

type Props = {
  open: boolean;
  /** What the person was trying to use, e.g. "Branded PDF receipts". */
  reason: string;
  /**
   * "pro" offers the one-time purchase as well. "ad" is for free reports: the
   * rewarded video is the only way in, and no price is ever shown.
   */
  mode?: "pro" | "ad";
  onClose: () => void;
  /** Called after the rewarded video completes, to run the blocked action once. */
  onRewarded: () => void;
  /** Returns an error message, or null when the purchase/restore succeeded. */
  onPurchase: () => Promise<string | null>;
  onRestore: () => Promise<string | null>;
};

const AD_SECONDS = 3;

/**
 * Two clean options instead of a dead end: a short rewarded video (ready for
 * an AdMob rewarded callback) or the one-time Pro purchase. No interstitials
 * and no blocking of normal logging.
 */
export default function ProPaywallDialog({
  open,
  reason,
  mode = "pro",
  onClose,
  onRewarded,
  onPurchase,
  onRestore,
}: Props) {
  const [phase, setPhase] = useState<"choice" | "ad" | "busy">("choice");
  const [seconds, setSeconds] = useState(AD_SECONDS);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!open) {
      setPhase("choice");
      setSeconds(AD_SECONDS);
      setMessage("");
    }
  }, [open]);

  useEffect(() => {
    if (phase !== "ad") return;
    if (seconds <= 0) {
      setPhase("choice");
      onRewarded();
      return;
    }
    const timer = window.setTimeout(() => setSeconds((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [phase, seconds, onRewarded]);

  if (!open) return null;

  const adOnly = mode === "ad";

  async function purchase(restore: boolean) {
    setPhase("busy");
    setMessage("");
    const error = restore ? await onRestore() : await onPurchase();
    setPhase("choice");
    if (error) setMessage(error);
  }

  return (
    <div className="pro-dialog-scrim" role="presentation" onClick={onClose}>
      <section
        className="pro-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="pro-dialog-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <span className="pro-dialog-badge">{adOnly ? "FREE" : "PRO"}</span>
        <h2 id="pro-dialog-title">Unlock {reason}</h2>
        <p className="pro-dialog-lead">
          {adOnly
            ? "This download is free. Watch one short video ad and it starts automatically when the video ends — no payment needed."
            : "This is a Pro feature. Watch a short video to unlock it once, or unlock Pro forever for your whole farm — no ads, every premium tool, and every teammate included."}
        </p>

        {phase === "ad" ? (
          <div className="pro-ad-player" role="status" aria-live="polite">
            <span className="pro-ad-label">Rewarded video</span>
            <strong>{seconds > 0 ? `${seconds}s` : "Finishing…"}</strong>
            <span className="field-hint">
              Your unlock is applied automatically when the video ends.
            </span>
          </div>
        ) : (
          <div className="pro-dialog-actions">
            <button
              type="button"
              className="button-ghost button-primary--block"
              disabled={phase === "busy"}
              onClick={() => {
                setMessage("");
                setSeconds(AD_SECONDS);
                setPhase("ad");
              }}
            >
              {adOnly
                ? "▶ Watch Short Video Ad to Download"
                : "▶ Watch Short Video Ad to Unlock Free"}
            </button>
            {adOnly ? null : (
              <>
                <button
                  type="button"
                  className="button-primary button-primary--block"
                  disabled={phase === "busy"}
                  onClick={() => void purchase(false)}
                >
                  {phase === "busy" ? "Checking…" : `Unlock Pro Forever (${PRO_PRICE_LABEL})`}
                </button>
                <button
                  type="button"
                  className="link-button"
                  disabled={phase === "busy"}
                  onClick={() => void purchase(true)}
                >
                  Restore Purchase
                </button>
              </>
            )}
          </div>
        )}

        {message ? (
          <p className="pro-dialog-message" role="alert">
            {message}
          </p>
        ) : null}
      </section>
    </div>
  );
}
