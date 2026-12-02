import type { Crop } from "../crops";
import {
  PESTICIDE_WEEK,
  formatPlantedDate,
  harvestStatus,
  type Records,
} from "../types";

export function HarvestBadge({ datePlanted }: { datePlanted: string }) {
  const status = harvestStatus(datePlanted);
  if (!status) return null;
  return (
    <span className={`harvest-badge harvest-badge--${status.stage}`}>{status.label}</span>
  );
}

type Tone = "pesticide" | "harvest" | "end";

type Alert = {
  id: string;
  tone: Tone;
  title: string;
  message: string;
  meta: string;
  icon: string;
};

type Props = {
  crops: Crop[];
  records: Records;
};

const ORDER: Record<Tone, number> = { end: 0, harvest: 1, pesticide: 2 };

export default function HarvestAlerts({ crops, records }: Props) {
  const alerts: Alert[] = [];

  for (const crop of crops) {
    const record = records[crop.id];
    if (!record) continue;
    for (const entry of record.plantingEntries) {
      const status = harvestStatus(entry.datePlanted);
      if (!status) continue;
      const planted = formatPlantedDate(entry.datePlanted);
      const meta = `${status.days} days since planting · ${crop.name}`;
      const id = `${crop.id}-${entry.id}`;

      if (status.stage === "end") {
        alerts.push({
          id: `end-${id}`,
          tone: "end",
          icon: "⚠️",
          title: "End Harvest: Week 12 reached",
          message: `Complete final harvest and cycle reset for ${crop.name} — planted ${planted}.`,
          meta,
        });
      } else if (status.stage === "harvest") {
        alerts.push({
          id: `harvest-${id}`,
          tone: "harvest",
          icon: "🌾",
          title: "Harvest Ready: Week 8 reached",
          message: `Begin harvesting ${crop.name} — planted ${planted}.`,
          meta,
        });
      } else if (status.weeks === PESTICIDE_WEEK) {
        alerts.push({
          id: `pesticide-${id}`,
          tone: "pesticide",
          icon: "🧴",
          title: "Apply pesticides: Week 6 reached",
          message: `Spray for pests now to protect ${crop.name} — planted ${planted}.`,
          meta,
        });
      }
    }
  }

  if (alerts.length === 0) return null;

  // Urgent end-of-harvest warnings first, then harvest readiness, then care tasks.
  alerts.sort((a, b) => (a.tone === b.tone ? a.meta.localeCompare(b.meta) : ORDER[a.tone] - ORDER[b.tone]));

  return (
    <section className="alerts" aria-label="Harvest notifications" aria-live="polite">
      {alerts.map((alert) => (
        <div
          key={alert.id}
          className={`alert alert--${alert.tone}`}
          role={alert.tone === "end" ? "alert" : "status"}
        >
          <span className="alert-icon" aria-hidden="true">
            {alert.icon}
          </span>
          <div className="alert-body">
            <span className="alert-title">{alert.title}</span>
            <span className="alert-message">{alert.message}</span>
            <span className="alert-meta">{alert.meta}</span>
          </div>
        </div>
      ))}
    </section>
  );
}
