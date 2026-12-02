import {
  averagePlantsPerBox,
  boxesPlanted,
  formatAverage,
  formatCount,
  formatPlantedDate,
  lastPlantedDate,
  lossReasonLabel,
  plasticName,
  plantsRemaining,
  totalLosses,
  totalPlants,
  type CropRecord,
  type PlasticType,
} from "../types";

export type ViewMode = "table" | "chart";

type ToggleProps = {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
};

export function ViewToggle({ mode, onChange }: ToggleProps) {
  return (
    <div className="view-toggle" role="group" aria-label="Overview display">
      <button
        type="button"
        className="view-toggle-button"
        aria-pressed={mode === "table"}
        onClick={() => onChange("table")}
      >
        <span aria-hidden="true">▦</span> Table
      </button>
      <button
        type="button"
        className="view-toggle-button"
        aria-pressed={mode === "chart"}
        onClick={() => onChange("chart")}
      >
        <span aria-hidden="true">▁▄█</span> Graph
      </button>
    </div>
  );
}

type Row = {
  label: string;
  value: string;
  note: string;
};

function tableRows(record: CropRecord, plastics: PlasticType[]): Row[] {
  const entryCount = record.plantingEntries.length;
  const average = averagePlantsPerBox(record);
  const usedPlastics = [
    ...new Set(record.plantingEntries.map((entry) => entry.plasticId)),
  ].map((id) => plasticName(plastics, id));

  return [
    {
      label: "Boxes planted",
      value: formatCount(boxesPlanted(record)),
      note: `${entryCount} ${entryCount === 1 ? "saved batch" : "saved batches"}`,
    },
    {
      label: "Plants per box",
      value: average === null ? "—" : formatAverage(average),
      note: average === null ? "no batches yet" : "average across batches",
    },
    {
      label: "Total plants",
      value: formatCount(totalPlants(record)),
      note: "all batches combined",
    },
    {
      label: "Plants lost",
      value: formatCount(totalLosses(record)),
      note:
        record.lossEntries.length > 0
          ? record.lossEntries
              .slice(0, 3)
              .map((entry) => lossReasonLabel(entry.reasonId, entry.note))
              .join(", ")
          : "no losses logged",
    },
    {
      label: "Plants remaining",
      value: formatCount(plantsRemaining(record)),
      note: "planted minus losses",
    },
    {
      label: "Box protectors installed",
      value: formatCount(record.boxProtectorsInstalled),
      note: "box protectors",
    },
    {
      label: "Plastic used",
      value: usedPlastics.length > 0 ? usedPlastics.join(", ") : "—",
      note: usedPlastics.length > 0 ? "across saved batches" : "no batches yet",
    },
    {
      label: "Last planted",
      value: formatPlantedDate(lastPlantedDate(record)),
      note: "latest batch",
    },
  ];
}

export function MetricsTable({
  record,
  plastics,
}: {
  record: CropRecord;
  plastics: PlasticType[];
}) {
  return (
    <table className="metrics-table">
      <caption className="sr-only">Production and inventory for this crop</caption>
      <thead>
        <tr>
          <th scope="col">Metric</th>
          <th scope="col" className="metrics-table-number">
            Value
          </th>
          <th scope="col">Details</th>
        </tr>
      </thead>
      <tbody>
        {tableRows(record, plastics).map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            <td className="metrics-table-number">{row.value}</td>
            <td className="metrics-table-note">{row.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MetricsChart({ record }: { record: CropRecord }) {
  const bars = [
    { label: "Boxes planted", value: boxesPlanted(record) },
    { label: "Total plants", value: totalPlants(record) },
    { label: "Plants lost", value: totalLosses(record) },
    { label: "Box protectors", value: record.boxProtectorsInstalled },
  ];
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  const empty = bars.every((bar) => bar.value === 0);

  if (empty) {
    return (
      <div className="chart-empty">
        <p>Nothing to chart yet.</p>
        <p className="chart-empty-sub">Save a planting batch to see this crop&apos;s graph.</p>
      </div>
    );
  }

  return (
    <div className="chart" role="img" aria-label="Bar graph of the crop's production and inventory">
      {bars.map((bar) => (
        <div className="chart-row" key={bar.label}>
          <span className="chart-label">{bar.label}</span>
          <span className="chart-track">
            <span
              className="chart-bar"
              style={{ width: `${Math.max((bar.value / max) * 100, bar.value > 0 ? 2 : 0)}%` }}
            />
          </span>
          <span className="chart-value">{formatCount(bar.value)}</span>
        </div>
      ))}
    </div>
  );
}
