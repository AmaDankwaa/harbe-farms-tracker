import { formatSyncTime } from "../sync";

type Props = {
  online: boolean;
  busy: boolean;
  pending: number;
  lastSyncedAt: string | null;
  error: string | null;
  message: string | null;
  onSync: () => void;
};

/**
 * Offline / team sync status. Records always save to this device first; the
 * Sync button is what shares them with every other signed-in device.
 */
export default function SyncBar({
  online,
  busy,
  pending,
  lastSyncedAt,
  error,
  message,
  onSync,
}: Props) {
  return (
    <div className="sync-panel">
      <div className="sync-status-row">
        <span className={`sync-dot ${online ? "is-online" : "is-offline"}`} aria-hidden="true" />
        <strong>{online ? "Online" : "Offline"}</strong>
        <span className="sync-note">
          {pending > 0
            ? `${pending} change${pending === 1 ? "" : "s"} not shared`
            : lastSyncedAt
              ? `Synced ${formatSyncTime(lastSyncedAt)}`
              : "No sync yet"}
        </span>
      </div>

      <button type="button" className="button-sync" onClick={onSync} disabled={busy}>
        {busy ? "Syncing…" : online ? "⇅ Sync now" : "Offline — saved on this device"}
      </button>

      {error ? (
        <p className="sync-message sync-message--error" role="alert">
          {error}
        </p>
      ) : message ? (
        <p className="sync-message" role="status">
          {message}
        </p>
      ) : !online ? (
        <p className="sync-message">Entries stay safe here and sync when the signal returns.</p>
      ) : null}
    </div>
  );
}
