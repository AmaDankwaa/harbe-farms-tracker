import { useState, type ReactNode } from "react";
import { ViewToggle, type ViewMode } from "./MetricsViews";

export type AnalyticsBar = {
  label: string;
  value: number;
  /** Value shown beside the bar, already formatted for its unit. */
  display: string;
};

type Props = {
  title: string;
  kicker?: string;
  /** Totals for the records captured so far, shown above the table or graph. */
  summary?: ReactNode;
  table: ReactNode;
  bars: AnalyticsBar[];
  empty?: string;
};

/**
 * Everything already captured for an entry log, under an Analytics heading.
 * The owner can read it as a table or switch to the same data as a graph.
 */
export default function RecordAnalytics({
  title,
  kicker,
  summary,
  table,
  bars,
  empty,
}: Props) {
  const [mode, setMode] = useState<ViewMode>("table");
  const max = Math.max(...bars.map((bar) => bar.value), 1);

  return (
    <article className="card">
      <div className="card-head analytics-head">
        <div>
          <h3>{title}</h3>
          <p className="field-hint">Everything captured so far · table or graph</p>
        </div>
        <div className="analytics-head-actions">
          {kicker ? <span className="card-kicker">{kicker}</span> : null}
          <ViewToggle mode={mode} onChange={setMode} />
        </div>
      </div>
      {summary}
      {mode === "table" ? (
        table
      ) : bars.length === 0 ? (
        <p className="log-empty">{empty ?? "Nothing to graph yet."}</p>
      ) : (
        <div className="chart" role="img" aria-label={`${title} graph`}>
          {bars.map((bar, index) => (
            <div className="chart-row" key={`${bar.label}-${index}`}>
              <span className="chart-label">{bar.label}</span>
              <span className="chart-track">
                <span
                  className="chart-bar"
                  style={{ width: `${Math.max((bar.value / max) * 100, bar.value > 0 ? 2 : 0)}%` }}
                />
              </span>
              <span className="chart-value">{bar.display}</span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
