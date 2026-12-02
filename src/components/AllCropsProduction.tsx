import { useState } from "react";
import type { Crop } from "../crops";
import {
  boxesPlanted,
  collectedByPlastic,
  createRecord,
  discardedByPlastic,
  formatCount,
  formatPlantedDate,
  lastPlantedDate,
  totalCollected,
  totalDiscarded,
  totalLosses,
  totalPlants,
  type CollectionEntry,
  type CropRecord,
  type DiscardEntry,
  type PlasticType,
  type Records,
} from "../types";
import { HarvestBadge } from "./HarvestStatus";
import { MetricsTable, ViewToggle, type ViewMode } from "./MetricsViews";

type Props = {
  crops: Crop[];
  records: Records;
  plastics: PlasticType[];
  collections: CollectionEntry[];
  discards: DiscardEntry[];
  onSelectCrop: (id: string) => void;
};

function recordFor(records: Records, cropId: string): CropRecord {
  return records[cropId] ?? createRecord();
}

/** Boxes planted into batches for one plastic type, summed across every crop. */
function plantedByPlastic(records: Records, plasticId: string): number {
  let total = 0;
  for (const record of Object.values(records)) {
    for (const entry of record.plantingEntries) {
      if (entry.plasticId === plasticId) total += entry.boxesPlanted;
    }
  }
  return total;
}

type Bar = { label: string; value: number };

function BarChart({ title, caption, bars }: { title: string; caption: string; bars: Bar[] }) {
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  const empty = bars.every((bar) => bar.value === 0);

  return (
    <div className="all-chart-block">
      <div className="all-chart-head">
        <h4>{title}</h4>
        <span className="all-chart-caption">{caption}</span>
      </div>
      {empty ? (
        <div className="chart-empty">
          <p>Nothing to chart yet.</p>
          <p className="chart-empty-sub">Save a planting batch to compare crops here.</p>
        </div>
      ) : (
        <div className="chart" role="img" aria-label={title}>
          {bars.map((bar) => (
            <div className="chart-row" key={bar.label}>
              <span className="chart-label">{bar.label}</span>
              <span className="chart-track">
                <span
                  className="chart-bar"
                  style={{
                    width: `${Math.max((bar.value / max) * 100, bar.value > 0 ? 2 : 0)}%`,
                  }}
                />
              </span>
              <span className="chart-value">{formatCount(bar.value)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AllCropsProduction({
  crops,
  records,
  plastics,
  collections,
  discards,
  onSelectCrop,
}: Props) {
  const [view, setView] = useState<ViewMode>("chart");
  const rows = crops.map((crop) => ({ crop, record: recordFor(records, crop.id) }));
  const totals = rows.reduce(
    (sum, row) => ({
      plants: sum.plants + totalPlants(row.record),
      boxes: sum.boxes + boxesPlanted(row.record),
      protectors: sum.protectors + row.record.boxProtectorsInstalled,
      batches: sum.batches + row.record.plantingEntries.length,
      lost: sum.lost + totalLosses(row.record),
    }),
    { plants: 0, boxes: 0, protectors: 0, batches: 0, lost: 0 },
  );

  const boxesCollected = totalCollected(collections);
  const boxesDiscarded = totalDiscarded(discards);
  const boxesInStock = boxesCollected - totals.boxes - boxesDiscarded;
  const utilisation =
    boxesCollected > 0
      ? Math.round(((totals.boxes + boxesDiscarded) / boxesCollected) * 100)
      : 0;

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🌿
          </span>
          <div>
            <h2 className="panel-title">All crops</h2>
            <p className="panel-sub">Production and inventory across every crop</p>
          </div>
        </div>
        <span className="chip">
          {crops.length} {crops.length === 1 ? "crop" : "crops"}
        </span>
      </div>

      <section className="box-stock-panel" aria-label="Box stock across the farm">
        <div className="box-stock-head">
          <div>
            <p className="box-stock-eyebrow">Shared farm stock</p>
            <h3 className="box-stock-title">Boxes collected</h3>
          </div>
          <span className="box-stock-chip">
            {plastics.length} plastic {plastics.length === 1 ? "type" : "types"}
          </span>
        </div>

        <div className="box-stock-body">
          <div className="box-stock-hero">
            <span className="box-stock-value">{formatCount(boxesCollected)}</span>
            <span className="box-stock-unit">boxes collected for the whole farm</span>
            <dl className="box-stock-metrics">
              <div>
                <dt>Planted</dt>
                <dd>{formatCount(totals.boxes)}</dd>
              </div>
              <div>
                <dt>Discarded</dt>
                <dd>{formatCount(boxesDiscarded)}</dd>
              </div>
              <div>
                <dt>In stock</dt>
                <dd className={boxesInStock < 0 ? "is-short" : undefined}>
                  {formatCount(boxesInStock)}
                </dd>
              </div>
              <div>
                <dt>Used</dt>
                <dd>{utilisation}%</dd>
              </div>
            </dl>
          </div>

          <ul className="box-stock-list">
            {plastics.map((plastic) => {
              const collected = collectedByPlastic(collections, plastic.id);
              const planted = plantedByPlastic(records, plastic.id);
              const discarded = discardedByPlastic(discards, plastic.id);
              const available = collected - planted - discarded;
              const share =
                collected > 0 ? Math.min(((planted + discarded) / collected) * 100, 100) : 0;
              return (
                <li className="box-stock-row" key={plastic.id}>
                  <div className="box-stock-row-head">
                    <span className="box-stock-name">{plastic.name}</span>
                    <span className={`box-stock-figure${available < 0 ? " is-short" : ""}`}>
                      {formatCount(available)} in stock
                    </span>
                  </div>
                  <span className="box-stock-track">
                    <span className="box-stock-fill" style={{ width: `${share}%` }} />
                  </span>
                  <span className="box-stock-meta">
                    {formatCount(collected)} collected · {formatCount(planted)} planted ·{" "}
                    {formatCount(discarded)} discarded
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {boxesInStock < 0 ? (
          <p className="box-stock-warning">
            ⚠️ Planted and discarded boxes exceed collections — log a collection below to balance
            farm stock.
          </p>
        ) : null}
      </section>

      <div className="all-summary">
        <div className="summary-stat">
          <span className="summary-label">Total plants</span>
          <span className="summary-value">{formatCount(totals.plants)}</span>
          <span className="summary-sub">All crops combined</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Plants lost</span>
          <span className="summary-value">{formatCount(totals.lost)}</span>
          <span className="summary-sub">Pest, stunting, elongation</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Box protectors</span>
          <span className="summary-value">{formatCount(totals.protectors)}</span>
          <span className="summary-sub">Installed farm-wide</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Saved batches</span>
          <span className="summary-value">{formatCount(totals.batches)}</span>
          <span className="summary-sub">Planting entries logged</span>
        </div>
      </div>

      <section className="view-card" aria-label="All crops overview">
        <div className="view-card-head">
          <div>
            <h3>Farm overview</h3>
            <p className="view-card-sub">
              {formatCount(totals.plants)} plants across {formatCount(totals.boxes)} planted boxes
              · {formatCount(boxesCollected)} collected · {formatCount(boxesDiscarded)} discarded
            </p>
          </div>
          <ViewToggle mode={view} onChange={setView} />
        </div>
        {view === "chart" ? (
          <div className="all-charts">
            <BarChart
              title="Plants by crop"
              caption="Compare planted volume"
              bars={rows.map(({ crop, record }) => ({
                label: crop.name,
                value: totalPlants(record),
              }))}
            />
            <BarChart
              title="Boxes planted by crop"
              caption="Boxes committed per crop"
              bars={rows.map(({ crop, record }) => ({
                label: crop.name,
                value: boxesPlanted(record),
              }))}
            />
          </div>
        ) : (
          <table className="metrics-table">
            <caption className="sr-only">Production across all crops</caption>
            <thead>
              <tr>
                <th scope="col">Crop</th>
                <th scope="col" className="metrics-table-number">
                  Plants
                </th>
                <th scope="col" className="metrics-table-number">
                  Boxes
                </th>
                <th scope="col" className="metrics-table-number">
                  Lost
                </th>
                <th scope="col" className="metrics-table-number">
                  Protectors
                </th>
                <th scope="col" className="metrics-table-number">
                  Batches
                </th>
                <th scope="col">Last planted</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ crop, record }) => (
                <tr key={crop.id}>
                  <th scope="row">
                    {crop.emoji} {crop.name}
                  </th>
                  <td className="metrics-table-number">{formatCount(totalPlants(record))}</td>
                  <td className="metrics-table-number">{formatCount(boxesPlanted(record))}</td>
                  <td className="metrics-table-number">{formatCount(totalLosses(record))}</td>
                  <td className="metrics-table-number">
                    {formatCount(record.boxProtectorsInstalled)}
                  </td>
                  <td className="metrics-table-number">
                    {formatCount(record.plantingEntries.length)}
                  </td>
                  <td className="metrics-table-note">{formatPlantedDate(lastPlantedDate(record))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="field-hint all-crops-hint">
        Showing every crop. Pick a crop above to log planting entries or adjust protectors.
      </p>

      <div className="crop-overview-grid">
        {rows.map(({ crop, record }) => {
          const batches = [...record.plantingEntries].reverse().slice(0, 3);
          return (
            <article className="crop-overview-card" key={crop.id}>
              <div className="crop-overview-head">
                <div className="crop-overview-title">
                  <span className="crop-emoji" aria-hidden="true">
                    {crop.emoji}
                  </span>
                  <h3>{crop.name}</h3>
                </div>
                <button
                  type="button"
                  className="button-ghost button-ghost--small"
                  onClick={() => onSelectCrop(crop.id)}
                >
                  Open crop →
                </button>
              </div>

              <div className="crop-mini-stats">
                <div className="crop-mini-stat">
                  <span className="crop-mini-label">Plants</span>
                  <span className="crop-mini-value">{formatCount(totalPlants(record))}</span>
                </div>
                <div className="crop-mini-stat">
                  <span className="crop-mini-label">Boxes</span>
                  <span className="crop-mini-value">{formatCount(boxesPlanted(record))}</span>
                </div>
                <div className="crop-mini-stat">
                  <span className="crop-mini-label">Protectors</span>
                  <span className="crop-mini-value">
                    {formatCount(record.boxProtectorsInstalled)}
                  </span>
                </div>
              </div>

              {batches.length === 0 ? (
                <p className="log-empty log-empty--flush">No planting batches saved yet.</p>
              ) : (
                <ul className="crop-mini-batches">
                  {batches.map((entry) => (
                    <li key={entry.id}>
                      <span className="crop-mini-batch-title">
                        {formatCount(entry.boxesPlanted)} boxes ×{" "}
                        {formatCount(entry.plantsPerBox)} plants
                      </span>
                      <span className="crop-mini-batch-meta">
                        {formatPlantedDate(entry.datePlanted)}
                      </span>
                      <HarvestBadge datePlanted={entry.datePlanted} />
                    </li>
                  ))}
                </ul>
              )}

              <details className="crop-mini-details">
                <summary>Full metrics</summary>
                <MetricsTable record={record} plastics={plastics} />
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
