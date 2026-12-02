import { useState, type FormEvent } from "react";
import type { Crop } from "../crops";
import {
  DEFAULT_PLANTS_PER_BOX,
  LOSS_REASONS,
  boxesPlanted,
  formatCount,
  formatLoggedAt,
  formatPlantedDate,
  lossReasonLabel,
  plasticName,
  todayIso,
  totalLosses,
  totalPlants,
  type CropRecord,
  type LossInput,
  type PlantingEntry,
  type PlasticType,
} from "../types";
import { HarvestBadge } from "./HarvestStatus";
import NumberInput, { Stepper } from "./NumberInput";
import { MetricsChart, MetricsTable, ViewToggle, type ViewMode } from "./MetricsViews";

type Props = {
  crop: Crop;
  record: CropRecord;
  plastics: PlasticType[];
  onAddEntry: (entry: Omit<PlantingEntry, "id" | "loggedAt">) => void;
  onUpdateEntry: (entryId: string, entry: Omit<PlantingEntry, "id" | "loggedAt">) => void;
  onRemoveEntry: (entryId: string) => void;
  onAddLoss: (entry: LossInput) => void;
  onRemoveLoss: (entryId: string) => void;
  onUpdate: (patch: Partial<CropRecord>) => void;
};

type Draft = {
  plasticId: string;
  boxesPlanted: number;
  plantsPerBox: number;
  datePlanted: string;
};

function freshDraft(plasticId: string): Draft {
  return {
    plasticId,
    boxesPlanted: 0,
    plantsPerBox: DEFAULT_PLANTS_PER_BOX,
    datePlanted: todayIso(),
  };
}

export default function CropPanel({
  crop,
  record,
  plastics,
  onAddEntry,
  onUpdateEntry,
  onRemoveEntry,
  onAddLoss,
  onRemoveLoss,
  onUpdate,
}: Props) {
  const [draft, setDraft] = useState<Draft>(() => freshDraft(plastics[0]?.id ?? ""));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>("chart");
  const [saved, setSaved] = useState(false);
  const [lossDraft, setLossDraft] = useState({ quantity: 0, reasonId: "pest", note: "" });
  const [lossSaved, setLossSaved] = useState(false);

  const selectedPlasticId = plastics.some((plastic) => plastic.id === draft.plasticId)
    ? draft.plasticId
    : plastics[0]?.id ?? "";
  const entries = [...record.plantingEntries].reverse();
  const draftPlants = draft.boxesPlanted * draft.plantsPerBox;
  const losses = [...record.lossEntries].reverse();
  const lostPlants = totalLosses(record);

  function saveLoss(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lossDraft.quantity <= 0) return;
    onAddLoss({
      quantity: lossDraft.quantity,
      reasonId: lossDraft.reasonId,
      note: lossDraft.reasonId === "other" ? lossDraft.note.trim() : "",
    });
    setLossDraft({ quantity: 0, reasonId: lossDraft.reasonId, note: "" });
    setLossSaved(true);
  }

  function change(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setSaved(false);
  }

  function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPlasticId || draft.boxesPlanted <= 0) return;
    const input = {
      plasticId: selectedPlasticId,
      boxesPlanted: draft.boxesPlanted,
      plantsPerBox: draft.plantsPerBox,
      datePlanted: draft.datePlanted,
    };
    if (editingId) {
      onUpdateEntry(editingId, input);
      setEditingId(null);
      setDraft(freshDraft(selectedPlasticId));
      return;
    }
    onAddEntry(input);
    setDraft(freshDraft(selectedPlasticId));
    setSaved(true);
  }

  function startEdit(entry: PlantingEntry) {
    setEditingId(entry.id);
    setSaved(false);
    setDraft({
      plasticId: entry.plasticId,
      boxesPlanted: entry.boxesPlanted,
      plantsPerBox: entry.plantsPerBox,
      datePlanted: entry.datePlanted,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(freshDraft(selectedPlasticId));
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            {crop.emoji}
          </span>
          <div>
            <h2 className="panel-title">{crop.name}</h2>
            <p className="panel-sub">Production &amp; inventory for this crop</p>
          </div>
        </div>
        <span className="chip">Active crop</span>
      </div>

      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>{editingId ? "Edit planting entry" : "New planting entry"}</h3>
            <span className="card-kicker">{editingId ? "Editing" : "Draft"}</span>
          </div>

          <form className="stack-form" onSubmit={saveEntry}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="entry-plastic">Plastic type</label>
              </div>
              <select
                id="entry-plastic"
                className="select-input"
                value={selectedPlasticId}
                onChange={(event) => change({ plasticId: event.target.value })}
              >
                {plastics.map((plastic) => (
                  <option key={plastic.id} value={plastic.id}>
                    {plastic.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <div className="field-label">
                <span>Plants per box</span>
                <span className="field-hint">Default 4</span>
              </div>
              <Stepper
                value={draft.plantsPerBox}
                onChange={(plantsPerBox) => change({ plantsPerBox })}
                min={1}
                max={99}
                ariaLabel="Plants per box for this entry"
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="entry-boxes">Boxes planted</label>
              </div>
              <NumberInput
                id="entry-boxes"
                value={draft.boxesPlanted}
                onChange={(boxes) => change({ boxesPlanted: boxes })}
                min={0}
                max={99999}
                ariaLabel="Boxes planted in this entry"
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="entry-date">Date planted</label>
              </div>
              <input
                id="entry-date"
                type="date"
                className="date-input"
                value={draft.datePlanted}
                onChange={(event) => change({ datePlanted: event.target.value })}
              />
            </div>

            <div className="total-plants">
              <span className="total-plants-label">Entry total plants</span>
              <span className="total-plants-value">{formatCount(draftPlants)}</span>
            </div>
            <p className="formula">
              {formatCount(draft.boxesPlanted)} boxes × {formatCount(draft.plantsPerBox)} plants per
              box
            </p>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!selectedPlasticId || draft.boxesPlanted <= 0}
            >
              {editingId ? "Save changes" : "Save entry"}
            </button>

            {editingId ? (
              <button type="button" className="button-ghost" onClick={cancelEdit}>
                Cancel edit
              </button>
            ) : null}
          </form>

          {saved ? (
            <p className="save-note">✓ Entry saved — the form is ready for a new batch.</p>
          ) : (
            <p className="field-hint">
              {editingId
                ? "Saving updates this batch and keeps its logged date."
                : "Saving records this batch and clears the form for the next entry."}
            </p>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Saved batches</h3>
            <span className="card-kicker">
              {record.plantingEntries.length} {record.plantingEntries.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          {entries.length === 0 ? (
            <p className="log-empty log-empty--flush">No planting entries saved for this crop yet.</p>
          ) : (
            <ul className="entry-list">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <div className="entry-main">
                    <span className="entry-head">
                      <span className="entry-title">
                        {formatCount(entry.boxesPlanted)} boxes ×{" "}
                        {formatCount(entry.plantsPerBox)} plants
                      </span>
                      <HarvestBadge datePlanted={entry.datePlanted} />
                    </span>
                    <span className="entry-plants">
                      {formatCount(entry.boxesPlanted * entry.plantsPerBox)} plants
                    </span>
                    <span className="entry-meta">
                      {formatPlantedDate(entry.datePlanted)} ·{" "}
                      {plasticName(plastics, entry.plasticId)}
                    </span>
                    <span className="entry-meta entry-meta--muted">
                      saved {formatLoggedAt(entry.loggedAt)}
                    </span>
                  </div>
                  <span className="entry-actions">
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => startEdit(entry)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="log-remove"
                      onClick={() => onRemoveEntry(entry.id)}
                      aria-label={`Remove entry of ${entry.boxesPlanted} boxes`}
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Box protectors</h3>
            <span className="card-kicker">Installed</span>
          </div>

          <div className="collected-hero">
            <span className="collected-value">{formatCount(record.boxProtectorsInstalled)}</span>
            <span className="collected-unit">protectors installed</span>
          </div>

          <div className="field field--spaced">
            <div className="field-label">
              <span>Adjust count</span>
            </div>
            <Stepper
              value={record.boxProtectorsInstalled}
              onChange={(boxProtectorsInstalled) => onUpdate({ boxProtectorsInstalled })}
              min={0}
              max={99999}
              ariaLabel="Box protectors installed"
            />
          </div>
          <p className="field-hint">Track protectors fitted around this crop's planted boxes.</p>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Plant losses</h3>
            <span className="card-kicker">
              {formatCount(lostPlants)} {lostPlants === 1 ? "plant" : "plants"} lost
            </span>
          </div>

          <form className="stack-form" onSubmit={saveLoss}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="loss-quantity">Plants lost</label>
              </div>
              <NumberInput
                id="loss-quantity"
                value={lossDraft.quantity}
                onChange={(quantity) => {
                  setLossDraft((current) => ({ ...current, quantity }));
                  setLossSaved(false);
                }}
                min={0}
                max={999999}
                ariaLabel="Plants lost in this entry"
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="loss-reason">Reason</label>
              </div>
              <select
                id="loss-reason"
                className="select-input"
                value={lossDraft.reasonId}
                onChange={(event) => {
                  setLossDraft((current) => ({ ...current, reasonId: event.target.value }));
                  setLossSaved(false);
                }}
              >
                {LOSS_REASONS.map((reason) => (
                  <option key={reason.id} value={reason.id}>
                    {reason.label}
                  </option>
                ))}
              </select>
            </div>

            {lossDraft.reasonId === "other" ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="loss-note">Describe the reason</label>
                </div>
                <input
                  id="loss-note"
                  type="text"
                  className="text-input"
                  value={lossDraft.note}
                  maxLength={80}
                  placeholder="e.g. Flooded beds"
                  onChange={(event) => {
                    setLossDraft((current) => ({ ...current, note: event.target.value }));
                    setLossSaved(false);
                  }}
                />
              </div>
            ) : null}

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={lossDraft.quantity <= 0}
            >
              Save plant loss
            </button>
          </form>

          {lossSaved ? (
            <p className="save-note">✓ Loss saved — the crop total is updated.</p>
          ) : (
            <p className="field-hint">
              Losses come off the planted total so remaining plants stay accurate.
            </p>
          )}

          {losses.length > 0 ? (
            <ul className="loss-list">
              {losses.map((entry) => (
                <li key={entry.id}>
                  <span className="loss-quantity">−{formatCount(entry.quantity)}</span>
                  <span className="loss-reason">{lossReasonLabel(entry.reasonId, entry.note)}</span>
                  <span className="loss-time">{formatLoggedAt(entry.loggedAt)}</span>
                  <button
                    type="button"
                    className="log-remove"
                    onClick={() => onRemoveLoss(entry.id)}
                    aria-label={`Remove loss of ${entry.quantity} plants`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      </div>

      <section className="view-card" aria-label="Crop overview">
        <div className="view-card-head">
          <div>
            <h3>Analytics</h3>
            <p className="view-card-sub">
              Everything captured so far · {formatCount(totalPlants(record))} plants across{" "}
              {formatCount(boxesPlanted(record))} planted boxes
            </p>
          </div>
          <ViewToggle mode={view} onChange={setView} />
        </div>
        {view === "table" ? (
          <MetricsTable record={record} plastics={plastics} />
        ) : (
          <MetricsChart record={record} />
        )}
      </section>
    </section>
  );
}
