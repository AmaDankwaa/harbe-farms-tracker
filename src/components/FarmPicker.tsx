import { useState, type FormEvent } from "react";
import type { FishDivision } from "../types";
import type { PoultryLocation } from "../types";

export type FarmId = "hydroponics" | "poultry" | "fish";

const FARMS: { id: FarmId; label: string; icon: string; description: string }[] = [
  {
    id: "hydroponics",
    label: "Hydroponics",
    icon: "🌿",
    description: "Crops, planting batches, sales, wallets, payroll and targets.",
  },
  {
    id: "poultry",
    label: "Poultry",
    icon: "🐔",
    description: "Egg and bird sales, batches, credit, mortality and poultry costs.",
  },
  {
    id: "fish",
    label: "Fish farm",
    icon: "🐟",
    description: "Hatchery batches, grow-out ponds, fingerling and table-fish sales.",
  },
];

type Props = {
  farms: FarmId[];
  farmName: string;
  userName: string;
  poultryLocations: PoultryLocation[];
  canManageLocations: boolean;
  /** Fish arms this sign-in may open; team accounts may get only one. */
  fishDivisions: ("hatchery" | "grow-out")[];
  onSelect: (farm: FarmId, locationId?: string) => void;
  onSelectFish: (division: FishDivision) => void;
  onAddLocation: (name: string) => void;
  onRemoveLocation: (id: string) => void;
  onSignOut: () => void;
};

/**
 * First screen after sign-in: the farms this account may open. Poultry can
 * hold several locations/teams, so choosing it asks which one first; the fish
 * farm asks whether the work is in the hatchery or the grow-out ponds.
 */
export default function FarmPicker({
  farms,
  farmName,
  userName,
  poultryLocations,
  canManageLocations,
  fishDivisions,
  onSelect,
  onSelectFish,
  onAddLocation,
  onRemoveLocation,
  onSignOut,
}: Props) {
  const [poultryOpen, setPoultryOpen] = useState(false);
  const [fishOpen, setFishOpen] = useState(false);
  const [newLocation, setNewLocation] = useState("");
  const shown = FARMS.filter((farm) => farms.includes(farm.id));

  function addLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newLocation.trim();
    if (!trimmed) return;
    onAddLocation(trimmed);
    setNewLocation("");
  }

  return (
    <div className="farm-picker">
      <div className="farm-picker-panel">
        <header className="farm-picker-head">
          <div>
            <p className="eyebrow">{farmName || "Farm operations"}</p>
            <h1>Choose a farm</h1>
            <p className="farm-picker-sub">
              Welcome, {userName}. Pick the farm you are working on today — its menu opens with
              only that farm&apos;s tools.
            </p>
          </div>
          <button type="button" className="link-button" onClick={onSignOut}>
            Sign out
          </button>
        </header>

        {poultryOpen ? (
          <section aria-label="Poultry locations">
            <button
              type="button"
              className="link-button farm-picker-back"
              onClick={() => setPoultryOpen(false)}
            >
              ← Back to farms
            </button>
            <h2 className="farm-picker-group">Which poultry location?</h2>
            <div className="farm-picker-grid">
              {poultryLocations.map((location) => (
                <button
                  key={location.id}
                  type="button"
                  className="farm-card"
                  onClick={() => onSelect("poultry", location.id)}
                >
                  <span className="farm-card-icon" aria-hidden="true">
                    🐔
                  </span>
                  <span className="farm-card-copy">
                    <strong>{location.name}</strong>
                    <span>Egg sales, batches and poultry team</span>
                  </span>
                  <span className="farm-card-go" aria-hidden="true">
                    →
                  </span>
                </button>
              ))}
            </div>

            {canManageLocations ? (
              <div className="farm-picker-locations">
                <form className="poultry-add-item" onSubmit={addLocation}>
                  <input
                    type="text"
                    className="text-input"
                    value={newLocation}
                    maxLength={40}
                    placeholder="e.g. Tema poultry branch"
                    aria-label="New poultry location name"
                    onChange={(event) => setNewLocation(event.target.value)}
                  />
                  <button
                    type="submit"
                    className="button-ghost button-ghost--small"
                    disabled={!newLocation.trim()}
                  >
                    Add location
                  </button>
                </form>
                <div className="farm-picker-location-list">
                  {poultryLocations.map((location) => (
                    <span key={location.id} className="chip chip--soft">
                      {location.name}
                      {poultryLocations.length > 1 ? (
                        <button
                          type="button"
                          className="chip-remove"
                          aria-label={`Remove ${location.name}`}
                          onClick={() => onRemoveLocation(location.id)}
                        >
                          ×
                        </button>
                      ) : null}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : fishOpen ? (
          <section aria-label="Fish farm work">
            <button
              type="button"
              className="link-button farm-picker-back"
              onClick={() => setFishOpen(false)}
            >
              ← Back to farms
            </button>
            <h2 className="farm-picker-group">Which part of the fish farm?</h2>
            <div className="farm-picker-grid">
              {fishDivisions.includes("hatchery") ? (
                <button type="button" className="farm-card" onClick={() => onSelectFish("hatchery")}>
                  <span className="farm-card-icon" aria-hidden="true">
                    🥚
                  </span>
                  <span className="farm-card-copy">
                    <strong>Hatchery</strong>
                    <span>Brood stock, egg estimates, hatching dates and reminders</span>
                  </span>
                  <span className="farm-card-go" aria-hidden="true">
                    →
                  </span>
                </button>
              ) : null}
              {fishDivisions.includes("grow-out") ? (
                <button type="button" className="farm-card" onClick={() => onSelectFish("grow-out")}>
                  <span className="farm-card-icon" aria-hidden="true">
                    🐟
                  </span>
                  <span className="farm-card-copy">
                    <strong>Grow-out</strong>
                    <span>Pond batches, stocking and grow-out reminders</span>
                  </span>
                  <span className="farm-card-go" aria-hidden="true">
                    →
                  </span>
                </button>
              ) : null}
            </div>
          </section>
        ) : (
          <div className="farm-picker-grid">
            {shown.map((farm) => (
              <button
                key={farm.id}
                type="button"
                className="farm-card"
                onClick={() => {
                  if (farm.id === "poultry") setPoultryOpen(true);
                  else if (farm.id === "fish") setFishOpen(true);
                  else onSelect(farm.id);
                }}
              >
                <span className="farm-card-icon" aria-hidden="true">
                  {farm.icon}
                </span>
                <span className="farm-card-copy">
                  <strong>{farm.label}</strong>
                  <span>{farm.description}</span>
                </span>
                <span className="farm-card-go" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
