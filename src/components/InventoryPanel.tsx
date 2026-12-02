import { useState, type FormEvent } from "react";
import {
  DISCARD_REASONS,
  collectedByPlastic,
  collectionCost,
  discardReasonLabel,
  discardedByPlastic,
  formatCount,
  formatCurrency,
  formatLoggedAt,
  plasticName,
  totalBoxCost,
  totalCollected,
  totalDiscarded,
  type CollectionEntry,
  type DiscardEntry,
  type DiscardInput,
  type PlasticType,
} from "../types";
import NumberInput from "./NumberInput";

type Props = {
  plastics: PlasticType[];
  collections: CollectionEntry[];
  discards: DiscardEntry[];
  onAddPlastic: (name: string) => void;
  onRemovePlastic: (id: string) => void;
  onLogCollection: (plasticId: string, quantity: number, costPerBox: number) => void;
  onRemoveCollection: (id: string) => void;
  onLogDiscard: (input: DiscardInput) => void;
  onRemoveDiscard: (id: string) => void;
};

export default function InventoryPanel({
  plastics,
  collections,
  discards,
  onAddPlastic,
  onRemovePlastic,
  onLogCollection,
  onRemoveCollection,
  onLogDiscard,
  onRemoveDiscard,
}: Props) {
  const [plasticId, setPlasticId] = useState(plastics[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [costPerBox, setCostPerBox] = useState(0);
  const [saved, setSaved] = useState(false);
  const [addingType, setAddingType] = useState(false);
  const [typeName, setTypeName] = useState("");
  const [discardPlasticId, setDiscardPlasticId] = useState(plastics[0]?.id ?? "");
  const [discardQuantity, setDiscardQuantity] = useState(1);
  const [discardReasonId, setDiscardReasonId] = useState<string>(DISCARD_REASONS[0].id);
  const [discardNote, setDiscardNote] = useState("");
  const [discardSaved, setDiscardSaved] = useState(false);

  const selectedId = plastics.some((plastic) => plastic.id === plasticId)
    ? plasticId
    : plastics[0]?.id ?? "";
  const total = totalCollected(collections);
  const discardedTotal = totalDiscarded(discards);
  const boxSpend = totalBoxCost(collections);
  const entryCost = costPerBox * quantity;
  const recent = [...collections].reverse();
  const recentDiscards = [...discards].reverse();
  const selectedDiscardId = plastics.some((plastic) => plastic.id === discardPlasticId)
    ? discardPlasticId
    : plastics[0]?.id ?? "";

  function saveDiscard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDiscardId || discardQuantity <= 0) return;
    onLogDiscard({
      plasticId: selectedDiscardId,
      quantity: discardQuantity,
      reasonId: discardReasonId,
      note: discardReasonId === "other" ? discardNote.trim() : "",
    });
    setDiscardQuantity(1);
    setDiscardNote("");
    setDiscardSaved(true);
  }

  function saveCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || quantity <= 0) return;
    onLogCollection(selectedId, quantity, costPerBox);
    setQuantity(1);
    setCostPerBox(0);
    setSaved(true);
  }

  function savePlasticType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!typeName.trim()) return;
    onAddPlastic(typeName);
    setTypeName("");
    setAddingType(false);
  }

  return (
    <section className="inventory" aria-label="Plastic and box inventory">
      <div className="inventory-head">
        <div>
          <p className="eyebrow">Shared stock</p>
          <h2 className="inventory-title">Plastic &amp; box inventory</h2>
          <p className="panel-sub">
            Boxes are collected for the whole farm — not per crop. Add a plastic type for each
            kind you buy.
          </p>
        </div>
        <div className="inventory-total">
          <div className="inventory-total-figures">
            <span className="inventory-total-value">{formatCount(total)}</span>
            <span className="inventory-total-label">boxes collected</span>
          </div>
          <div className="inventory-total-figures inventory-total-figures--discard">
            <span className="inventory-total-value">{formatCount(discardedTotal)}</span>
            <span className="inventory-total-label">discarded</span>
          </div>
          <div className="inventory-total-figures">
            <span className="inventory-total-value">{formatCurrency(boxSpend)}</span>
            <span className="inventory-total-label">spent on boxes</span>
          </div>
        </div>
      </div>

      <div className="entry-grid inventory-grid">
        <article className="card">
          <div className="card-head">
            <h3>Plastic types</h3>
            <span className="card-kicker">Stock</span>
          </div>

          <ul className="plastic-list">
            {plastics.map((plastic) => (
              <li key={plastic.id}>
                <span className="plastic-name">{plastic.name}</span>
                <span className="plastic-count">
                  {formatCount(collectedByPlastic(collections, plastic.id))} boxes
                  {discardedByPlastic(discards, plastic.id) > 0
                    ? ` · ${formatCount(discardedByPlastic(discards, plastic.id))} discarded`
                    : ""}
                </span>
                {plastics.length > 1 ? (
                  <button
                    type="button"
                    className="log-remove"
                    onClick={() => onRemovePlastic(plastic.id)}
                    aria-label={`Remove ${plastic.name}`}
                    title={`Remove ${plastic.name} and its logged collections`}
                  >
                    ×
                  </button>
                ) : null}
              </li>
            ))}
          </ul>

          {addingType ? (
            <form className="inline-form" onSubmit={savePlasticType}>
              <label className="sr-only" htmlFor="new-plastic-name">
                Plastic type name
              </label>
              <input
                id="new-plastic-name"
                className="text-input"
                value={typeName}
                autoFocus
                maxLength={40}
                placeholder="e.g. Lettuce crate"
                onChange={(event) => setTypeName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setTypeName("");
                    setAddingType(false);
                  }
                }}
              />
              <button
                type="submit"
                className="button-primary button-primary--small"
                disabled={!typeName.trim()}
              >
                Add
              </button>
              <button
                type="button"
                className="button-ghost"
                onClick={() => {
                  setTypeName("");
                  setAddingType(false);
                }}
              >
                Cancel
              </button>
            </form>
          ) : (
            <button type="button" className="add-crop-toggle" onClick={() => setAddingType(true)}>
              + Add plastic type
            </button>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Log collection</h3>
            <span className="card-kicker">New entry</span>
          </div>

          <form className="stack-form" onSubmit={saveCollection}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="collection-plastic">Plastic type</label>
              </div>
              <select
                id="collection-plastic"
                className="select-input"
                value={selectedId}
                onChange={(event) => {
                  setPlasticId(event.target.value);
                  setSaved(false);
                }}
              >
                {plastics.map((plastic) => (
                  <option key={plastic.id} value={plastic.id}>
                    {plastic.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="collection-quantity">Boxes collected</label>
                </div>
                <NumberInput
                  id="collection-quantity"
                  value={quantity}
                  onChange={(value) => {
                    setQuantity(value);
                    setSaved(false);
                  }}
                  min={0}
                  max={99999}
                  ariaLabel="Boxes collected in this entry"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="collection-cost">Cost per box</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="collection-cost"
                  decimal
                  value={costPerBox}
                  onChange={(value) => {
                    setCostPerBox(value);
                    setSaved(false);
                  }}
                  min={0}
                  max={99999}
                  ariaLabel="Cost per box in cedis"
                />
              </div>
            </div>

            <div className="sale-total-preview">
              <span>
                {formatCount(quantity)} boxes × {formatCurrency(costPerBox)}
              </span>
              <span className="sale-total-preview-value">{formatCurrency(entryCost)}</span>
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!selectedId || quantity <= 0}
            >
              Save entry
            </button>
          </form>

          {saved ? (
            <p className="save-note">✓ Entry saved — ready for the next collection.</p>
          ) : (
            <p className="field-hint">
              Saving adds the boxes to stock and clears the quantity for the next entry.
            </p>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Log discarded boxes</h3>
            <span className="card-kicker">Write-off</span>
          </div>

          <form className="stack-form" onSubmit={saveDiscard}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="discard-plastic">Plastic type</label>
              </div>
              <select
                id="discard-plastic"
                className="select-input"
                value={selectedDiscardId}
                onChange={(event) => {
                  setDiscardPlasticId(event.target.value);
                  setDiscardSaved(false);
                }}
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
                <label htmlFor="discard-quantity">Boxes discarded</label>
              </div>
              <NumberInput
                id="discard-quantity"
                value={discardQuantity}
                onChange={(value) => {
                  setDiscardQuantity(value);
                  setDiscardSaved(false);
                }}
                min={0}
                max={99999}
                ariaLabel="Boxes discarded in this entry"
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="discard-reason">Reason</label>
              </div>
              <select
                id="discard-reason"
                className="select-input"
                value={discardReasonId}
                onChange={(event) => {
                  setDiscardReasonId(event.target.value);
                  setDiscardSaved(false);
                }}
              >
                {DISCARD_REASONS.map((reason) => (
                  <option key={reason.id} value={reason.id}>
                    {reason.label}
                  </option>
                ))}
              </select>
            </div>

            {discardReasonId === "other" ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="discard-note">Describe the reason</label>
                </div>
                <input
                  id="discard-note"
                  type="text"
                  className="text-input"
                  value={discardNote}
                  maxLength={80}
                  placeholder="e.g. Crushed in transit"
                  onChange={(event) => {
                    setDiscardNote(event.target.value);
                    setDiscardSaved(false);
                  }}
                />
              </div>
            ) : null}

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!selectedDiscardId || discardQuantity <= 0}
            >
              Save discarded boxes
            </button>
          </form>

          {discardSaved ? (
            <p className="save-note">✓ Discard logged — farm stock has been reduced.</p>
          ) : (
            <p className="field-hint">
              Discarded boxes leave stock and never count towards planting.
            </p>
          )}
        </article>
      </div>

      {recent.length === 0 ? (
        <p className="log-empty log-empty--card">No collections logged yet.</p>
      ) : (
        <ul className="log inventory-log">
          {recent.map((entry) => (
            <li key={entry.id}>
              <span className="log-main">
                <span className="log-boxes">+{formatCount(entry.quantity)}</span>
                <span className="log-plastic">{plasticName(plastics, entry.plasticId)}</span>
                {entry.costPerBox > 0 ? (
                  <span className="log-cost">
                    {formatCurrency(entry.costPerBox)}/box · {formatCurrency(collectionCost(entry))}
                  </span>
                ) : null}
                <span className="log-time">{formatLoggedAt(entry.loggedAt)}</span>
              </span>
              <button
                type="button"
                className="log-remove"
                onClick={() => onRemoveCollection(entry.id)}
                aria-label={`Remove collection of ${entry.quantity} boxes`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {recentDiscards.length === 0 ? (
        <p className="log-empty log-empty--card">No discarded boxes logged yet.</p>
      ) : (
        <ul className="log inventory-log discard-log">
          {recentDiscards.map((entry) => (
            <li key={entry.id}>
              <span className="log-main">
                <span className="log-boxes log-boxes--discard">−{formatCount(entry.quantity)}</span>
                <span className="log-plastic">{plasticName(plastics, entry.plasticId)}</span>
                <span className="discard-reason">
                  {discardReasonLabel(entry.reasonId, entry.note)}
                </span>
                <span className="log-time">{formatLoggedAt(entry.loggedAt)}</span>
              </span>
              <button
                type="button"
                className="log-remove"
                onClick={() => onRemoveDiscard(entry.id)}
                aria-label={`Remove discard of ${entry.quantity} boxes`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
