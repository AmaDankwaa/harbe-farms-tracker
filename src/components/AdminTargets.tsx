import { useEffect, useMemo, useState } from "react";
import {
  branchName,
  completedSalesTotal,
  formatCurrency,
  formatLoggedAt,
  plantsRemaining,
  round2,
  saleTotal,
  type Branch,
  type Expense,
  type Records,
  type Sale,
  type WalletLedgerEntry,
} from "../types";
import {
  PROGRAM_WEEKS,
  buildTasks,
  buildWeeklySeries,
  computeSnapshot,
  currentProgramPosition,
  milestoneWeek,
  parseTargetsPayload,
  programPosition,
  targetsPayload,
  type FarmTargets,
  type TargetStatus,
  type TargetsState,
  type TeamCheckIn,
  type YearTarget,
} from "../targets";

type Props = {
  state: TargetsState;
  records: Records;
  sales: Sale[];
  expenses: Expense[];
  ledger: WalletLedgerEntry[];
  branches: Branch[];
  activeBranchId: string | null;
  canEdit: boolean;
  checkIns: TeamCheckIn[];
  onToggleTask: (id: string) => void;
  onDismissAlerts: (ids: string[]) => void;
  onToggleMilestone: (id: string) => void;
  onSaveConfig: (config: FarmTargets) => void;
  onReset: () => void;
  /** Pro workspaces see the built-in recurring schedules; free ones do not. */
  includeRecurring: boolean;
};

const STATUS_META: Record<TargetStatus, { label: string; dot: string }> = {
  "on-track": { label: "On track", dot: "🟢" },
  warning: { label: "Warning", dot: "🟡" },
  critical: { label: "Critical lag", dot: "🔴" },
  none: { label: "No target", dot: "⚪" },
};

function StatusPill({ status }: { status: TargetStatus }) {
  return (
    <span className={`target-pill target-pill--${status}`}>
      <span aria-hidden="true">{STATUS_META[status].dot}</span>
      {STATUS_META[status].label}
    </span>
  );
}

function percent(actual: number, target: number): number {
  if (target <= 0) return 0;
  return Math.round((actual / target) * 100);
}

function signedMoney(value: number): string {
  if (Math.abs(value) < 0.005) return formatCurrency(0);
  return `${value > 0 ? "+" : "−"}${formatCurrency(Math.abs(value))}`;
}

/** "GH₵ 400 – GH₵ 660", or a single figure when the plan gives one number. */
function payRange(min: number, max: number): string {
  if (max <= 0 && min <= 0) return formatCurrency(0);
  if (max <= min) return formatCurrency(min);
  return `${formatCurrency(min)} – ${formatCurrency(max)}`;
}

type TargetSection = "overview" | "trend" | "operations" | "todo" | "config";

const TARGET_SECTIONS: { id: TargetSection; label: string; adminOnly?: boolean }[] = [
  { id: "overview", label: "Overview" },
  { id: "trend", label: "Trend & pipeline" },
  { id: "operations", label: "Branches & pay" },
  { id: "todo", label: "Milestones & To-Do" },
  { id: "config", label: "Config", adminOnly: true },
];

export default function AdminTargets({
  state,
  records,
  sales,
  expenses,
  ledger,
  branches,
  activeBranchId,
  canEdit,
  checkIns,
  onToggleTask,
  onDismissAlerts,
  onToggleMilestone,
  onSaveConfig,
  onReset,
  includeRecurring,
}: Props) {
  const years = state.config.years;
  const [yearNumber, setYearNumber] = useState(years[0]?.year ?? 1);
  const target: YearTarget =
    years.find((year) => year.year === yearNumber) ?? years[0] ?? defaultYear();
  const yearIndex = target.year;

  const [week, setWeek] = useState(() => currentProgramPosition(state.config.startDate, yearIndex).week);
  const [playing, setPlaying] = useState(false);
  const [whatIf, setWhatIf] = useState(0);
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [showAlerts, setShowAlerts] = useState(true);
  const [showConfig, setShowConfig] = useState(false);
  const [section, setSection] = useState<TargetSection>("overview");
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState("");

  const series = useMemo(
    () => buildWeeklySeries(records, sales, expenses, state.config.startDate, yearIndex),
    [records, sales, expenses, state.config.startDate, yearIndex],
  );
  const activeSlots = useMemo(
    () => Object.values(records).reduce((sum, record) => sum + plantsRemaining(record), 0),
    [records],
  );
  const completedSales = useMemo(() => completedSalesTotal(sales), [sales]);
  const snapshot = useMemo(
    () =>
      computeSnapshot({
        target,
        yearIndex,
        week,
        series,
        activeSlots,
        completedSales,
        ledger,
        simFactor: whatIf,
      }),
    [target, yearIndex, week, series, activeSlots, completedSales, ledger, whatIf],
  );
  const reserveBalance = ledger.find((wallet) => wallet.id === "reserve")?.balance ?? 0;
  const tasks = useMemo(
    () =>
      buildTasks({
        target,
        yearIndex,
        snapshot,
        reserveBalance,
        doneMilestones: state.doneMilestones,
      }).filter((task) => includeRecurring || task.kind !== "recurring"),
    [target, yearIndex, snapshot, reserveBalance, state.doneMilestones, includeRecurring],
  );

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setWeek((current) => Math.min(PROGRAM_WEEKS, current + 1));
    }, 1200);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (playing && week >= PROGRAM_WEEKS) setPlaying(false);
  }, [playing, week]);

  function chooseYear(next: number) {
    setYearNumber(next);
    setWeek(currentProgramPosition(state.config.startDate, next).week);
    setPlaying(false);
  }

  const openTasks = tasks.filter((task) => !state.doneTasks.includes(task.id));
  const doneTasks = tasks.filter((task) => state.doneTasks.includes(task.id));
  const alerts = openTasks.filter((task) => !state.dismissed.includes(task.id));
  const listedTasks =
    filter === "open" ? openTasks : filter === "done" ? doneTasks : [...openTasks, ...doneTasks];

  const chartStart = Math.max(1, snapshot.week - 11);
  const chartPoints = series.slice(chartStart - 1, snapshot.week);
  const chartMax = Math.max(
    target.weeklyBoxesPlantedTarget,
    target.weeklyHarvestBoxesTarget,
    ...chartPoints.map((point) => Math.max(point.planted, point.harvestBoxes)),
    1,
  );

  // Planting entries are farm-wide, so they cannot be split by branch.
  const plantedWeek = round2(
    Object.values(records).reduce((sum, record) => {
      return (
        sum +
        record.plantingEntries.reduce((inner, entry) => {
          const position = programPosition(entry.datePlanted, state.config.startDate);
          return position && position.year === yearIndex && position.week === snapshot.week
            ? inner + entry.boxesPlanted
            : inner;
        }, 0)
      );
    }, 0),
  );

  const weekBranches = branches.map((branch) => {
    const branchSales = sales.filter((sale) => {
      if (sale.branchId !== branch.id) return false;
      const position = programPosition(sale.dateSold, state.config.startDate);
      return Boolean(position && position.year === yearIndex && position.week === snapshot.week);
    });
    return {
      id: branch.id,
      name: branch.name,
      harvest: round2(branchSales.reduce((sum, sale) => sum + sale.quantity, 0)),
      revenue: round2(branchSales.reduce((sum, sale) => sum + saleTotal(sale), 0)),
    };
  });
  const weekTotals = weekBranches.reduce(
    (totals, row) => ({
      harvest: round2(totals.harvest + row.harvest),
      revenue: round2(totals.revenue + row.revenue),
    }),
    { harvest: 0, revenue: 0 },
  );

  const yearMilestones = target.milestones.map((milestone) => {
    const fires = milestoneWeek(milestone, target.year);
    const withinYear = fires - (target.year - 1) * PROGRAM_WEEKS;
    const done = state.doneMilestones.includes(milestone.id);
    const currentProgramWeek = (target.year - 1) * PROGRAM_WEEKS + snapshot.week;
    const status = done ? "done" : fires <= currentProgramWeek ? "due" : "upcoming";
    return {
      ...milestone,
      fires,
      withinYear,
      done,
      status,
      when: milestone.month ? `Month ${milestone.month}` : `Week ${milestone.week ?? 1}`,
    };
  });

  function openConfig() {
    setJsonText(JSON.stringify(targetsPayload(state.config), null, 2));
    setJsonError("");
    setShowConfig(true);
  }

  function applyJson() {
    try {
      const config = parseTargetsPayload(JSON.parse(jsonText), state.config.startDate);
      onSaveConfig(config);
      setJsonError("");
      setShowConfig(false);
      if (!config.years.some((year) => year.year === yearNumber)) {
        setYearNumber(config.years[0]?.year ?? 1);
      }
    } catch (error) {
      setJsonError(error instanceof Error ? error.message : "That JSON could not be read.");
    }
  }

  return (
    <section className="panel targets-panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🎯
          </span>
          <div>
            <h2 className="panel-title">Admin targets &amp; To-Do</h2>
            <p className="panel-sub">
              {state.config.farmId.replace(/_/g, " ")} · year {yearIndex} plan switched against
              live farm data
            </p>
          </div>
        </div>
        <div className="targets-head-actions">
          <button
            type="button"
            className={`target-bell ${alerts.length > 0 ? "target-bell--alert" : ""}`}
            aria-expanded={showAlerts}
            onClick={() => setShowAlerts((current) => !current)}
          >
            <span aria-hidden="true">🔔</span>
            {alerts.length > 0 ? <span className="target-bell-count">{alerts.length}</span> : null}
            <span className="target-bell-label">{alerts.length > 0 ? "Alerts" : "Clear"}</span>
          </button>
          <span className="chip">{canEdit ? "Admin" : "Read only"}</span>
        </div>
      </div>

      {showAlerts && alerts.length > 0 ? (
        <div className="target-alerts" role="status" aria-live="polite">
          {alerts.slice(0, 4).map((task) => (
            <div className={`target-alert target-alert--${task.severity}`} key={task.id}>
              <span className="target-alert-dot" aria-hidden="true" />
              <div className="target-alert-body">
                <p className="target-alert-title">{task.title}</p>
                <span className="target-alert-meta">
                  {task.kind} · triggered week{" "}
                  {task.triggerWeek}
                </span>
              </div>
              {canEdit ? (
                <button
                  type="button"
                  className="target-alert-dismiss"
                  aria-label={`Clear notification: ${task.title}`}
                  onClick={() => onDismissAlerts([task.id])}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
          {alerts.length > 1 && canEdit ? (
            <button
              type="button"
              className="button-ghost button-ghost--small target-alert-clear"
              onClick={() => onDismissAlerts(alerts.map((task) => task.id))}
            >
              Clear all {alerts.length}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="targets-toolbar">
        <div className="targets-years" role="tablist" aria-label="Target year">
          {years.map((year) => (
            <button
              key={year.year}
              type="button"
              role="tab"
              aria-selected={year.year === yearIndex}
              className={`targets-year ${year.year === yearIndex ? "targets-year--active" : ""}`}
              onClick={() => chooseYear(year.year)}
            >
              Year {year.year}
              <span className="targets-year-sub">
                {year.projected ? "projected · " : ""}
                {year.weeklyHarvestBoxesTarget} boxes/wk
              </span>
            </button>
          ))}
        </div>

        <div className="target-live">
          <div className="target-live-row">
            <button
              type="button"
              className={`target-play ${playing ? "target-play--on" : ""}`}
              onClick={() => {
                if (week >= PROGRAM_WEEKS) setWeek(1);
                setPlaying((current) => !current);
              }}
            >
              {playing ? "❚❚ Pause" : "▶ Simulate live"}
            </button>
            <button
              type="button"
              className="button-ghost button-ghost--small"
              onClick={() => {
                setPlaying(false);
                setWeek(currentProgramPosition(state.config.startDate, yearIndex).week);
              }}
            >
              Today
            </button>
            <span className={`target-live-dot ${playing ? "target-live-dot--on" : ""}`} />
            <span className="target-live-label">
              Week {week} of {PROGRAM_WEEKS}
              {whatIf !== 0 ? ` · simulated ${whatIf > 0 ? "+" : ""}${whatIf}%` : ""}
            </span>
          </div>
          <div className="target-live-controls">
            <label className="target-slider">
              <span>Tracking week</span>
              <input
                type="range"
                min={1}
                max={PROGRAM_WEEKS}
                value={week}
                onChange={(event) => {
                  setPlaying(false);
                  setWeek(Number(event.target.value));
                }}
              />
            </label>
            <label className="target-slider">
              <span>What-if variance</span>
              <input
                type="range"
                min={-30}
                max={30}
                step={5}
                value={whatIf}
                onChange={(event) => setWhatIf(Number(event.target.value))}
              />
              <b>{whatIf > 0 ? `+${whatIf}` : whatIf}%</b>
            </label>
          </div>
        </div>
      </div>

      <div className="targets-sections" role="tablist" aria-label="Targets sections">
        {TARGET_SECTIONS.filter((entry) => !entry.adminOnly || canEdit).map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={section === entry.id}
            className={`targets-section ${section === entry.id ? "targets-section--active" : ""}`}
            onClick={() => setSection(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {section === "overview" ? (
        <>
      <div className="target-plan">
        <div>
          <span className="target-plan-label">Plan</span>
          <b>{target.projected ? "Projected" : "Master plan"}</b>
        </div>
        <div>
          <span className="target-plan-label">Revenue band</span>
          <b>
            {formatCurrency(target.revenueTargetMin)} – {formatCurrency(target.revenueTargetMax)}
          </b>
        </div>
        <div>
          <span className="target-plan-label">Net profit target</span>
          <b>{formatCurrency(target.netProfitTarget)}</b>
        </div>
        <div>
          <span className="target-plan-label">Partner pay / month</span>
          <b>{payRange(target.partnerPayMin, target.partnerPayMax)}</b>
        </div>
        <div>
          <span className="target-plan-label">Founder pay / month</span>
          <b>{payRange(target.founderPayMin, target.founderPayMax)}</b>
        </div>
        <div>
          <span className="target-plan-label">Active slots</span>
          <b>{target.activeSlotsTarget.toLocaleString()}</b>
        </div>
      </div>

      <div className="target-kpis">
        <article className={`target-kpi target-kpi--${snapshot.harvestStatus}`}>
          <div className="target-kpi-head">
            <span className="target-kpi-label">Weekly harvest attainment</span>
            <StatusPill status={snapshot.harvestStatus} />
          </div>
          <span className="target-kpi-value">
            {snapshot.weekHarvest} <small>/ {target.weeklyHarvestBoxesTarget} boxes</small>
          </span>
          <span className="target-meter">
            <span
              className={`target-meter-fill target-meter-fill--${snapshot.harvestStatus}`}
              style={{ width: `${Math.min(100, percent(snapshot.weekHarvest, target.weeklyHarvestBoxesTarget))}%` }}
            />
            <span className="target-meter-mark" />
          </span>
          <span className="target-kpi-sub">
            {percent(snapshot.weekHarvest, target.weeklyHarvestBoxesTarget)}% of the weekly target ·{" "}
            {snapshot.harvestHeads} heads against {target.weeklyHarvestHeadsTarget}
          </span>
        </article>

        <article className={`target-kpi target-kpi--${snapshot.plantingStatus}`}>
          <div className="target-kpi-head">
            <span className="target-kpi-label">Weekly planting attainment</span>
            <StatusPill status={snapshot.plantingStatus} />
          </div>
          <span className="target-kpi-value">
            {snapshot.weekPlanted} <small>/ {target.weeklyBoxesPlantedTarget} boxes</small>
          </span>
          <span className="target-meter">
            <span
              className={`target-meter-fill target-meter-fill--${snapshot.plantingStatus}`}
              style={{ width: `${Math.min(100, percent(snapshot.weekPlanted, target.weeklyBoxesPlantedTarget))}%` }}
            />
            <span className="target-meter-mark" />
          </span>
          <span className="target-kpi-sub">
            {percent(snapshot.weekPlanted, target.weeklyBoxesPlantedTarget)}% planted in week {week}
            {snapshot.plantingLagTwoWeeks ? " · 2 weeks of lag" : ""}
          </span>
        </article>

        <article className={`target-kpi target-kpi--${snapshot.revenueStatus}`}>
          <div className="target-kpi-head">
            <span className="target-kpi-label">Revenue year to date</span>
            <StatusPill status={snapshot.revenueStatus} />
          </div>
          <span className="target-kpi-value">{formatCurrency(snapshot.revenueYtd)}</span>
          <span className="target-meter">
            <span
              className={`target-meter-fill target-meter-fill--${snapshot.revenueStatus}`}
              style={{ width: `${Math.min(100, percent(snapshot.revenueYtd, snapshot.revenueExpectedMin))}%` }}
            />
            <span className="target-meter-mark" />
          </span>
          <span className="target-kpi-sub">
            Expected {formatCurrency(snapshot.revenueExpectedMin)} by week {week} ·{" "}
            <b className={snapshot.revenueYtd < snapshot.revenueExpectedMin ? "target-loss" : ""}>
              {signedMoney(round2(snapshot.revenueYtd - snapshot.revenueExpectedMin))}
            </b>{" "}
            variance
          </span>
        </article>

        <article className={`target-kpi target-kpi--${snapshot.profitStatus}`}>
          <div className="target-kpi-head">
            <span className="target-kpi-label">Net profit year to date</span>
            <StatusPill status={snapshot.profitStatus} />
          </div>
          <span className="target-kpi-value">{formatCurrency(snapshot.netProfitYtd)}</span>
          <span className="target-meter">
            <span
              className={`target-meter-fill target-meter-fill--${snapshot.profitStatus}`}
              style={{ width: `${Math.min(100, percent(snapshot.netProfitYtd, snapshot.netProfitExpected))}%` }}
            />
            <span className="target-meter-mark" />
          </span>
          <span className="target-kpi-sub">
            Expected {formatCurrency(snapshot.netProfitExpected)} ·{" "}
            <b className={snapshot.netProfitYtd < snapshot.netProfitExpected ? "target-loss" : ""}>
              {signedMoney(round2(snapshot.netProfitYtd - snapshot.netProfitExpected))}
            </b>{" "}
            variance
          </span>
        </article>

        <article className={`target-kpi target-kpi--${snapshot.slotsStatus}`}>
          <div className="target-kpi-head">
            <span className="target-kpi-label">Active growing slots</span>
            <StatusPill status={snapshot.slotsStatus} />
          </div>
          <span className="target-kpi-value">
            {snapshot.activeSlots.toLocaleString()} <small>/ {target.activeSlotsTarget}</small>
          </span>
          <span className="target-meter">
            <span
              className={`target-meter-fill target-meter-fill--${snapshot.slotsStatus}`}
              style={{ width: `${Math.min(100, percent(snapshot.activeSlots, target.activeSlotsTarget))}%` }}
            />
            <span className="target-meter-mark" />
          </span>
          <span className="target-kpi-sub">
            Plants still standing after logged losses, across every crop
          </span>
        </article>

        <article
          className={`target-kpi ${snapshot.reserveGap > 0 ? "target-kpi--critical" : "target-kpi--on-track"}`}
        >
          <div className="target-kpi-head">
            <span className="target-kpi-label">Reserve ringfence</span>
            <StatusPill status={snapshot.reserveGap > 0 ? "critical" : "on-track"} />
          </div>
          <span className="target-kpi-value">{formatCurrency(snapshot.reserveBalance)}</span>
          <span className="target-meter">
            <span
              className={`target-meter-fill target-meter-fill--${snapshot.reserveGap > 0 ? "critical" : "on-track"}`}
              style={{ width: `${Math.min(100, percent(snapshot.reserveBalance, snapshot.reserveFloor))}%` }}
            />
            <span className="target-meter-mark" />
          </span>
          <span className="target-kpi-sub">
            {snapshot.reserveGap > 0
              ? `${formatCurrency(snapshot.reserveGap)} short of the 33.3% floor (${formatCurrency(snapshot.reserveFloor)})`
              : `Above the 33.3% floor of ${formatCurrency(snapshot.reserveFloor)}`}
          </span>
        </article>
      </div>

        </>
      ) : null}

      {section === "trend" ? (
      <div className="target-grid">
        <article className="card target-card target-card--wide">
          <div className="card-head">
            <h3>Weekly planting vs harvest</h3>
            <span className="dash-legend">
              <span className="legend-dot target-legend-plant" /> Planted
              <span className="legend-dot target-legend-harvest" /> Harvested
            </span>
          </div>

          <div className="target-chart-wrap">
            <span
              className="target-chart-line"
              style={{
                bottom: `${Math.min(100, (target.weeklyHarvestBoxesTarget / chartMax) * 100)}%`,
              }}
            >
              <span>target {target.weeklyHarvestBoxesTarget}</span>
            </span>
            <div className="target-chart" role="img" aria-label="Weekly planting and harvest boxes">
              {chartPoints.map((point) => (
                <div
                  className="target-col"
                  key={point.week}
                  title={`Week ${point.week}: ${point.planted} boxes planted, ${point.harvestBoxes} boxes harvested`}
                >
                  <div className="target-col-bars">
                    <span
                      className="target-bar target-bar--plant"
                      style={{
                        height: `${point.planted > 0 ? Math.max(3, (point.planted / chartMax) * 100) : 0}%`,
                      }}
                    />
                    <span
                      className="target-bar target-bar--harvest"
                      style={{
                        height: `${point.harvestBoxes > 0 ? Math.max(3, (point.harvestBoxes / chartMax) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <span className="target-col-label">{point.week}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="dash-note">
            Weeks {chartStart}–{week} of year {yearIndex}. The dashed line is the weekly harvest
            target.
          </p>
        </article>

        <article className="card target-card">
          <div className="card-head">
            <h3>10-week pipeline check</h3>
            <span className="card-kicker">Kratky cycle</span>
          </div>
          <p className="target-pipeline-note">
            Lettuce needs a 10-week cycle, so this week&apos;s harvest should match the planting
            target from week {Math.max(1, week - 10)}.
          </p>
          <div className="target-pipeline">
            <div className="target-pipeline-row">
              <span>Planted in week {Math.max(1, week - 10)}</span>
              <b>{snapshot.pipelinePlanted} boxes</b>
            </div>
            <div className="target-pipeline-row">
              <span>Harvested this week</span>
              <b>{snapshot.pipelineHarvest} boxes</b>
            </div>
            <div className="target-pipeline-row target-pipeline-row--total">
              <span>Pipeline gap</span>
              <b className={snapshot.pipelineHarvest < snapshot.pipelinePlanted ? "target-loss" : ""}>
                {signedMoney(round2(snapshot.pipelineHarvest - snapshot.pipelinePlanted))}
              </b>
            </div>
            <div className="target-pipeline-row">
              <span>Weekly planting target</span>
              <b>{target.weeklyBoxesPlantedTarget} boxes</b>
            </div>
          </div>
          <p className="dash-note">
            {snapshot.pipelineHarvest < target.weeklyBoxesPlantedTarget * 0.95
              ? `Harvest is at ${percent(snapshot.pipelineHarvest, target.weeklyBoxesPlantedTarget)}% of the week-${Math.max(1, week - 10)} planting target — check germination and nutrient batching.`
              : "Harvest is keeping pace with the planting that fed it."}
          </p>
        </article>

        </div>
      ) : null}

      {section === "operations" ? (
      <div className="target-grid">
        <article className="card target-card">
          <div className="card-head">
            <h3>This week by branch</h3>
            <span className="card-kicker">Week {week}</span>
          </div>
          {branches.length === 0 ? (
            <p className="log-empty log-empty--flush">No branches configured.</p>
          ) : (
            <table className="branch-table">
              <thead>
                <tr>
                  <th scope="col">Branch</th>
                  <th scope="col">Harvest</th>
                  <th scope="col">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {weekBranches.map((row) => (
                  <tr
                    key={row.id}
                    className={row.id === activeBranchId ? "target-row--current" : undefined}
                  >
                    <td>{row.name}</td>
                    <td>{row.harvest}</td>
                    <td>{formatCurrency(row.revenue)}</td>
                  </tr>
                ))}
                <tr className="branch-table-total">
                  <td>All branches</td>
                  <td>{weekTotals.harvest}</td>
                  <td>{formatCurrency(weekTotals.revenue)}</td>
                </tr>
              </tbody>
            </table>
          )}
          <p className="dash-note">
            Farm-wide planting in week {week}: {plantedWeek} boxes (planting entries are not tagged
            to a branch).
            {activeBranchId ? ` ${branchName(branches, activeBranchId)} is the active branch.` : ""}
          </p>
        </article>

        <article className="card target-card">
          <div className="card-head">
            <h3>Pay &amp; staffing — year {yearIndex}</h3>
            <span className="card-kicker">Monthly, each partner</span>
          </div>
          <div className="target-pipeline target-pay-rows">
            <div className="target-pipeline-row">
              <span>Partner role</span>
              <b>{target.partnerTitle || "—"}</b>
            </div>
            <div className="target-pipeline-row">
              <span>Partner pay</span>
              <b>{payRange(target.partnerPayMin, target.partnerPayMax)}</b>
            </div>
            <div className="target-pipeline-row">
              <span>On top of pay</span>
              <b>{target.partnerBonusNote || "—"}</b>
            </div>
            <div className="target-pipeline-row">
              <span>Founder pay</span>
              <b>{payRange(target.founderPayMin, target.founderPayMax)}</b>
            </div>
            <div className="target-pipeline-row target-pipeline-row--total">
              <span>Staffing</span>
              <b>{target.staffingPlan || "—"}</b>
            </div>
          </div>
          <p className="dash-note">
            Pay reviews, promotions and hires are raised as to-dos when their program month comes
            due, so each step is checked against the surplus before it is paid.
          </p>
        </article>

        </div>
      ) : null}

      {section === "todo" ? (
      <div className="target-grid">
        <article className="card target-card">
          <div className="card-head">
            <h3>Year {yearIndex} milestones</h3>
            <span className="card-kicker">
              {yearMilestones.filter((milestone) => milestone.done).length}/{yearMilestones.length} done
            </span>
          </div>
          {yearMilestones.length === 0 ? (
            <p className="log-empty log-empty--flush">No milestones configured for this year.</p>
          ) : (
            <ul className="target-milestones">
              {yearMilestones.map((milestone) => (
                <li
                  key={milestone.id}
                  className={`target-milestone target-milestone--${milestone.status}`}
                >
                  <button
                    type="button"
                    className={`target-check ${milestone.done ? "target-check--on" : ""}`}
                    aria-pressed={milestone.done}
                    aria-label={`Mark milestone done: ${milestone.task}`}
                    disabled={!canEdit}
                    onClick={() => onToggleMilestone(milestone.id)}
                  >
                    {milestone.done ? "✓" : ""}
                  </button>
                  <div className="target-milestone-body">
                    <p className="target-milestone-title">{milestone.task}</p>
                    <span className="target-milestone-meta">
                      {milestone.when} · fires week {milestone.withinYear} ·{" "}
                      {milestone.status === "due"
                        ? "due now"
                        : milestone.status === "done"
                          ? "signed off"
                          : "upcoming"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card target-card target-card--wide">
          <div className="card-head">
            <h3>Automated To-Do list</h3>
            <div className="target-todo-head">
              <span className="card-kicker">
                {openTasks.length} open · {doneTasks.length} done
              </span>
              <div className="target-filters" role="tablist" aria-label="To-do filter">
                {(["open", "done", "all"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={filter === option}
                    className={`target-filter ${filter === option ? "target-filter--active" : ""}`}
                    onClick={() => setFilter(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {listedTasks.length === 0 ? (
            <p className="log-empty log-empty--flush">
              {filter === "done"
                ? "Nothing ticked off yet — complete a task to see it here."
                : "No tasks triggered for this week. Move the tracking slider to see other weeks."}
            </p>
          ) : (
            <ul className="target-todos">
              {listedTasks.map((task) => {
                const done = state.doneTasks.includes(task.id);
                return (
                  <li key={task.id} className={`target-todo ${done ? "target-todo--done" : ""}`}>
                    <button
                      type="button"
                      className={`target-check ${done ? "target-check--on" : ""}`}
                      aria-pressed={done}
                      aria-label={`${done ? "Reopen" : "Complete"} ${task.title}`}
                      disabled={!canEdit}
                      onClick={() => onToggleTask(task.id)}
                    >
                      {done ? "✓" : ""}
                    </button>
                    <div className="target-todo-body">
                      <p className="target-todo-title">{task.title}</p>
                      <p className="target-todo-detail">{task.detail}</p>
                      {(() => {
                        const latest = [...checkIns]
                          .filter((entry) => entry.taskId === task.id)
                          .sort((a, b) => b.at.localeCompare(a.at))[0];
                        if (!latest) return null;
                        return (
                          <p className={`team-checkin team-checkin--${latest.kind}`}>
                            {latest.kind === "completed" ? "✅ Completed" : "🤝 Co-worked"} by{" "}
                            {latest.staffName} at {formatLoggedAt(latest.at)}
                          </p>
                        );
                      })()}
                      <div className="target-todo-tags">
                        <span className={`target-tag target-tag--${task.kind}`}>{task.kind}</span>
                        <span className={`target-tag target-tag--${task.severity}`}>
                          {task.severity}
                        </span>
                        <span className="target-tag">week {task.triggerWeek}</span>
                      </div>
                    </div>
                    {canEdit && !done ? (
                      <button
                        type="button"
                        className="target-todo-dismiss"
                        aria-label={`Clear notification for ${task.title}`}
                        onClick={() => onDismissAlerts([task.id])}
                      >
                        {state.dismissed.includes(task.id) ? "notify me" : "clear alert"}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="dash-note">
            Triggers fire from the calendar (weekly planting, pay reviews and promotions, hires,
            CapEx milestones, the year-2 crop wave) and from variance (2-week planting lag above
            15%, reserve below the 33.3% ringfence).
          </p>
        </article>

        </div>
      ) : null}

      {section === "config" ? (
      <div className="target-grid">
        {canEdit ? (
          <article className="card target-card target-card--wide">
            <div className="card-head">
              <h3>Targets configuration</h3>
              <div className="target-todo-head">
                <span className="card-kicker">Admin only</span>
                {showConfig ? (
                  <button
                    type="button"
                    className="button-ghost button-ghost--small"
                    onClick={() => setShowConfig(false)}
                  >
                    Close
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button-ghost button-ghost--small"
                    onClick={openConfig}
                  >
                    Edit JSON
                  </button>
                )}
              </div>
            </div>
            {showConfig ? (
              <>
                <p className="dash-note">
                  Paste the master targets payload. Milestones accept either a week of the target
                  year or a program month.
                </p>
                <textarea
                  className="target-json"
                  spellCheck={false}
                  value={jsonText}
                  onChange={(event) => setJsonText(event.target.value)}
                  rows={16}
                />
                {jsonError ? <p className="target-error">{jsonError}</p> : null}
                <div className="target-config-actions">
                  <button type="button" className="button-primary" onClick={applyJson}>
                    Apply targets
                  </button>
                  <button
                    type="button"
                    className="button-ghost button-ghost--small"
                    onClick={() => {
                      if (!window.confirm("Restore the default master plan?")) return;
                      onReset();
                      setShowConfig(false);
                    }}
                  >
                    Reset to master plan
                  </button>
                </div>
              </>
            ) : (
              <p className="dash-note">
                Farm {state.config.startDate} start · {years.length} yearly plans ·{" "}
                {years.reduce((sum, year) => sum + year.milestones.length, 0)} milestones tracked.
                Years marked projected follow the growth curve of the master plan — replace them with
                your own figures.
                Use Edit JSON to ingest the master targets payload.
              </p>
            )}
          </article>
        ) : null}
      </div>
      ) : null}
    </section>
  );
}

function defaultYear(): YearTarget {
  return {
    year: 1,
    weeklyBoxesPlantedTarget: 0,
    weeklyHarvestBoxesTarget: 0,
    weeklyHarvestHeadsTarget: 0,
    activeSlotsTarget: 0,
    revenueTargetMin: 0,
    revenueTargetMax: 0,
    netProfitTarget: 0,
    partnerTitle: "",
    partnerPayMin: 0,
    partnerPayMax: 0,
    partnerBonusNote: "",
    founderPayMin: 0,
    founderPayMax: 0,
    staffingPlan: "",
    milestones: [],
  };
}
