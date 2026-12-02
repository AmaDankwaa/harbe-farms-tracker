import { useState, type FormEvent } from "react";
import { type Crop } from "../crops";
import { formatCount, totalPlants, type Records } from "../types";

type Props = {
  crops: Crop[];
  activeCropId: string | null;
  records: Records;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onAddCrop: (name: string) => void;
  onRemoveCrop: (id: string) => void;
};

export default function CropToggles({
  crops,
  activeCropId,
  records,
  onToggle,
  onSelectAll,
  onAddCrop,
  onRemoveCrop,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    onAddCrop(name);
    setName("");
    setAdding(false);
  }

  return (
    <div className="crop-bar">
      <div className="crop-toggles" role="group" aria-label="Select a crop">
        <button
          type="button"
          className="crop-toggle crop-toggle--all"
          aria-pressed={activeCropId === null}
          onClick={onSelectAll}
        >
          <span className="crop-emoji" aria-hidden="true">
            🌿
          </span>
          <span className="crop-name">All crops</span>
        </button>
        {crops.map((crop) => {
          const isActive = crop.id === activeCropId;
          const record = records[crop.id];
          const plants = record ? totalPlants(record) : 0;
          return (
            <div className="crop-item" key={crop.id}>
              <button
                type="button"
                className="crop-toggle"
                aria-pressed={isActive}
                onClick={() => onToggle(crop.id)}
              >
                <span className="crop-emoji" aria-hidden="true">
                  {crop.emoji}
                </span>
                <span className="crop-name">{crop.name}</span>
                {plants > 0 ? <span className="crop-badge">{formatCount(plants)} plants</span> : null}
              </button>
              <button
                type="button"
                className="crop-remove"
                onClick={() => onRemoveCrop(crop.id)}
                aria-label={`Remove ${crop.name}`}
                title={`Remove ${crop.name}`}
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>

      {adding ? (
        <form className="add-crop-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="new-crop-name">
            New crop name
          </label>
          <input
            id="new-crop-name"
            className="text-input"
            value={name}
            autoFocus
            maxLength={32}
            placeholder="Crop name"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setName("");
                setAdding(false);
              }
            }}
          />
          <button type="submit" className="button-primary button-primary--small" disabled={!name.trim()}>
            Add
          </button>
          <button
            type="button"
            className="button-ghost"
            onClick={() => {
              setName("");
              setAdding(false);
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" className="add-crop-toggle" onClick={() => setAdding(true)}>
          + Add crop
        </button>
      )}
    </div>
  );
}
