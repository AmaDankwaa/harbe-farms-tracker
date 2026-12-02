import { useMemo, useState, type FormEvent } from "react";
import NumberInput from "./NumberInput";
import {
  formatCount,
  formatPlantedDate,
  hatcheryHatchRate,
  hatcherySummary,
  todayIso,
  type HatcheryBatch,
  type HatcheryBatchInput,
} from "../types";

type Props = {
  batches: HatcheryBatch[];
  isAdmin: boolean;
  onAdd: (input: HatcheryBatchInput) => void;
  onRemove: (id: string) => void;
};

function emptyDraft() {
  return { name: "", dateSet: todayIso(), eggsSet: 0, chicksHatched: 0, notes: "" };
}

/** Hatchery egg sets and how many chicks each one produced. */
export default function HatcheryPanel({ batches, isAdmin, onAdd, onRemove }: Props) {
  const [draft, setDraft] = useState(emptyDraft);
  const summary = useMemo(() => hatcherySummary(batches), [batches]);
  const ordered = useMemo(
    () =>
      [...batches].sort(
        (a, b) => b.dateSet.localeCompare(a.dateSet) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [batches],
  );

  function change(patch: Partial<ReturnType<typeof emptyDraft>>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || draft.eggsSet <= 0) return;
    onAdd({
      name: draft.name.trim(),
      dateSet: draft.dateSet,
      eggsSet: draft.eggsSet,
      chicksHatched: draft.chicksHatched,
      notes: draft.notes,
    });
    setDraft(emptyDraft());
  }

  return (
    <section className="poultry-module" aria-label="Hatchery">
      <div className="panel-head poultry-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🥚
          </span>
          <div>
            <h2 className="panel-title">Hatchery</h2>
            <p className="panel-sub">
              Record each set of eggs, the hatch date and the chicks that came out.
            </p>
          </div>
        </div>
        <span className="chip">Hatchery</span>
      </div>

      <div className="poultry-body">
        <div className="sales-summary">
          <div className="summary-stat">
            <span className="summary-label">Egg sets</span>
            <span className="summary-value">{formatCount(summary.batches)}</span>
            <span className="summary-sub">Recorded batches</span>
          </div>
          <div className="summary-stat">
            <span className="summary-label">Eggs set</span>
            <span className="summary-value">{formatCount(summary.eggsSet)}</span>
            <span className="summary-sub">Across every batch</span>
          </div>
          <div className="summary-stat">
            <span className="summary-label">Chicks hatched</span>
            <span className="summary-value">{formatCount(summary.chicksHatched)}</span>
            <span className="summary-sub">Live chicks recorded</span>
          </div>
          <div className="summary-stat summary-stat--credit">
            <span className="summary-label">Hatch rate</span>
            <span className="summary-value">
              {summary.hatchRate === null ? "—" : `${summary.hatchRate.toFixed(1)}%`}
            </span>
            <span className="summary-sub">Chicks ÷ eggs set</span>
          </div>
        </div>

        <div className="entry-grid">
          <article className="card">
            <div className="card-head">
              <h3>Record an egg set</h3>
              <span className="card-kicker">New batch</span>
            </div>
            <form className="stack-form" onSubmit={submit}>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="hatchery-name">Batch name</label>
                </div>
                <input
                  id="hatchery-name"
                  type="text"
                  className="text-input"
                  value={draft.name}
                  maxLength={40}
                  placeholder="e.g. Set 12 · March"
                  onChange={(event) => change({ name: event.target.value })}
                />
              </div>
              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="hatchery-date">Date set</label>
                  </div>
                  <input
                    id="hatchery-date"
                    type="date"
                    className="date-input"
                    value={draft.dateSet}
                    onChange={(event) => change({ dateSet: event.target.value })}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="hatchery-eggs">Eggs set</label>
                  </div>
                  <NumberInput
                    id="hatchery-eggs"
                    value={draft.eggsSet}
                    onChange={(eggsSet) => change({ eggsSet })}
                    min={0}
                    max={999999}
                    ariaLabel="Eggs set"
                  />
                </div>
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="hatchery-chicks">Chicks hatched</label>
                  <span className="field-hint">Leave 0 until hatch day</span>
                </div>
                <NumberInput
                  id="hatchery-chicks"
                  value={draft.chicksHatched}
                  onChange={(chicksHatched) => change({ chicksHatched })}
                  min={0}
                  max={999999}
                  ariaLabel="Chicks hatched"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="hatchery-notes">Notes</label>
                  <span className="field-hint">Optional</span>
                </div>
                <textarea
                  id="hatchery-notes"
                  className="text-input text-area"
                  rows={2}
                  value={draft.notes}
                  placeholder="Incubator, temperature, fertility notes…"
                  onChange={(event) => change({ notes: event.target.value })}
                />
              </div>
              <button
                type="submit"
                className="button-primary button-primary--block"
                disabled={!draft.name.trim() || draft.eggsSet <= 0}
              >
                Save egg set
              </button>
            </form>
          </article>

          <article className="card">
            <div className="card-head">
              <h3>Hatch ledger</h3>
              <span className="card-kicker">
                {formatCount(ordered.length)} {ordered.length === 1 ? "batch" : "batches"}
              </span>
            </div>
            {ordered.length === 0 ? (
              <p className="log-empty">No egg sets recorded yet.</p>
            ) : (
              <ul className="poultry-log-list">
                {ordered.map((batch) => {
                  const rate = hatcheryHatchRate(batch);
                  return (
                    <li key={batch.id} className="poultry-log-item">
                      <div className="poultry-log-head">
                        <span className="poultry-log-kind poultry-log-kind--eggs">
                          {batch.name}
                        </span>
                        <span className="poultry-log-count">
                          {formatCount(batch.chicksHatched)} / {formatCount(batch.eggsSet)} chicks
                        </span>
                        <span className="poultry-log-date">
                          {formatPlantedDate(batch.dateSet)}
                        </span>
                        {isAdmin ? (
                          <button
                            type="button"
                            className="link-button link-button--danger"
                            onClick={() => onRemove(batch.id)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                      <p className="poultry-capital-meta">
                        Hatch rate {rate === null ? "—" : `${rate.toFixed(1)}%`}
                      </p>
                      {batch.notes ? (
                        <p className="poultry-log-comment">{batch.notes}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
