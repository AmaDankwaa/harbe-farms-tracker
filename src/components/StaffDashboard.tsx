import { useMemo, useState, type FormEvent } from "react";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  accraTodayIso,
  assetLedger,
  assetWeekStart,
  completedSalesTotal,
  formatCurrency,
  formatLoggedAt,
  formatPlantedDate,
  groupByCustomer,
  maskPhone,
  plantsRemaining,
  round2,
  todayIso,
  type CustomerOrder,
  type Expense,
  type ExpenseInput,
  type FarmProfile,
  type OpsLogEntry,
  type OpsLogKind,
  type Payslip,
  type Records,
  type RevenueAsset,
  type Sale,
  type Staff,
  type WalletLedgerEntry,
} from "../types";
import type { Crop } from "../crops";
import {
  buildTasks,
  buildWeeklySeries,
  computeSnapshot,
  programPosition,
  statusFor,
  type TeamCheckInKind,
  type TargetsState,
} from "../targets";
import {
  FEATURES,
  salaryForMonth,
  weeklyTargetKind,
  type FeaturePermissions,
} from "../permissions";
import { formatMonth, monthKey, alreadyPaid } from "../types";
import NumberInput from "./NumberInput";
import StaffPayslips from "./StaffPayslips";

function cropLabel(cropId: string, crops: Crop[]): string {
  return crops.find((crop) => crop.id === cropId)?.name ?? "—";
}

type Props = {
  member: Staff;
  permissions: FeaturePermissions;
  ownerRest: boolean;
  farm: FarmProfile;
  payslips: Payslip[];
  targets: TargetsState;
  records: Records;
  sales: Sale[];
  expenses: Expense[];
  ledger: WalletLedgerEntry[];
  crops: Crop[];
  assets: RevenueAsset[];
  opsLogs: OpsLogEntry[];
  orders: CustomerOrder[];
  onCheckIn: (taskId: string, kind: TeamCheckInKind) => string | null;
  onAddOpsLog: (input: Omit<OpsLogEntry, "id" | "loggedAt">) => void;
  onRemoveOpsLog: (id: string) => void;
  onAddOrder: (input: Omit<CustomerOrder, "id" | "loggedAt">) => void;
  onRemoveOrder: (id: string) => void;
  onAddExpense: (input: ExpenseInput) => void;
  onLogAssetSale: (
    id: string,
    input: { date: string; driverName: string; target: number; actual: number; notes: string },
  ) => void;
};

type TabId = "week" | "payslips" | "logs" | "expenses" | "orders" | "asset" | "financials";

const OPS_LABELS: Record<OpsLogKind, string> = {
  crop: "Crop health & nutrient",
  sorting: "Sorting & packaging",
  training: "Training & onboarding",
};

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  const nextMonth = String(date.getMonth() + 1).padStart(2, "0");
  const nextDay = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${nextMonth}-${nextDay}`;
}

export default function StaffDashboard({
  member,
  permissions,
  ownerRest,
  farm,
  payslips,
  targets,
  records,
  sales,
  expenses,
  ledger,
  crops,
  assets,
  opsLogs,
  orders,
  onCheckIn,
  onAddOpsLog,
  onRemoveOpsLog,
  onAddOrder,
  onRemoveOrder,
  onAddExpense,
  onLogAssetSale,
}: Props) {
  const allowedKinds = (["crop", "sorting", "training"] as OpsLogKind[]).filter((kind) =>
    kind === "crop" ? permissions.cropLogs : kind === "sorting" ? permissions.sorting : permissions.training,
  );
  const tabs: { id: TabId; label: string }[] = [
    { id: "week", label: "My week" },
    { id: "payslips", label: "My payslips" },
    ...(allowedKinds.length > 0 ? [{ id: "logs" as TabId, label: "Team logs" }] : []),
    ...(permissions.expenses ? [{ id: "expenses" as TabId, label: "Expenses" }] : []),
    ...(permissions.orders ? [{ id: "orders" as TabId, label: "Customer orders" }] : []),
    ...(permissions.assetDriver ? [{ id: "asset" as TabId, label: "🛺 Aboboyaa" }] : []),
    ...(permissions.masterDirectory ? [{ id: "financials" as TabId, label: "Full financials" }] : []),
  ];
  const [tab, setTab] = useState<TabId>("week");

  const targetKind = weeklyTargetKind(member.jobTitle);
  const today = accraTodayIso();
  const position = programPosition(today, targets.config.startDate);
  const yearIndex = position?.year ?? targets.config.years[0]?.year ?? 1;
  const target =
    targets.config.years.find((year) => year.year === yearIndex) ?? targets.config.years[0];
  const week = position?.week ?? 1;
  const series = useMemo(
    () => buildWeeklySeries(records, sales, expenses, targets.config.startDate, yearIndex),
    [records, sales, expenses, targets.config.startDate, yearIndex],
  );
  const activeSlots = useMemo(
    () => Object.values(records).reduce((sum, record) => sum + plantsRemaining(record), 0),
    [records],
  );
  const completedSales = useMemo(() => completedSalesTotal(sales), [sales]);
  const tasks = useMemo(() => {
    if (!target) return [];
    const snapshot = computeSnapshot({
      target,
      yearIndex: target.year,
      week,
      series,
      activeSlots,
      completedSales,
      ledger,
    });
    return buildTasks({
      target,
      yearIndex: target.year,
      snapshot,
      reserveBalance: ledger.find((wallet) => wallet.id === "reserve")?.balance ?? 0,
      doneMilestones: targets.doneMilestones,
    }).slice(0, 10);
  }, [target, week, series, activeSlots, completedSales, ledger, targets.doneMilestones]);

  const asset = assets.find((item) => item.purchased) ?? assets[0] ?? null;
  const remittance = useMemo(() => {
    if (!asset) return { target: 0, actual: 0, entries: [], credit: 0, reserve: 0, split: false };
    const weekStart = assetWeekStart(today);
    const weekEnd = addDays(weekStart, 6);
    const entries = asset.salesEntries
      .filter((entry) => entry.date >= weekStart && entry.date <= weekEnd)
      .sort((a, b) => b.date.localeCompare(a.date));
    const actual = round2(entries.reduce((sum, entry) => sum + entry.actual, 0));
    const targetTotal = round2(
      entries.reduce((sum, entry) => sum + entry.target, 0) ||
        Math.max(0, asset.defaultDailyTarget) * 7,
    );
    const book = assetLedger(asset, expenses);
    return {
      target: targetTotal,
      actual,
      entries,
      credit: book.creditRemaining,
      reserve: book.maintenanceReserve,
      split: book.splitActive,
    };
  }, [asset, today, expenses]);

  const weekPoint = series[week - 1] ?? {
    planted: 0,
    harvestBoxes: 0,
    harvestHeads: 0,
    revenue: 0,
    expenses: 0,
  };

  const [checkMessage, setCheckMessage] = useState<{ taskId: string; text: string; ok: boolean } | null>(
    null,
  );

  function checkIn(taskId: string, kind: TeamCheckInKind) {
    const error = onCheckIn(taskId, kind);
    setCheckMessage({
      taskId,
      text: error ?? (kind === "completed" ? "✅ Task completed and logged." : "🤝 Presence logged."),
      ok: !error,
    });
  }

  return (
    <section className="staff-workspace">
      <div className="staff-hero">
        <span className="panel-emoji" aria-hidden="true">
          👷
        </span>
        <div className="staff-hero-body">
          <h2 className="panel-title">{member.name}</h2>
          <p className="panel-sub">
            {member.jobTitle} · Staff ID {member.id} · joined{" "}
            {formatPlantedDate(member.joinedAt.slice(0, 10))}
          </p>
          <div className="permission-chips">
            {member.specialPartner ? (
              <span className="partner-badge">⭐ Special Business Partner · 30% Aboboyaa share</span>
            ) : null}
            {FEATURES.filter((feature) => permissions[feature.key]).map((feature) => (
              <span key={feature.key} className="permission-chip">
                {feature.label.split(" (")[0]}
              </span>
            ))}
            {ownerRest && permissions.masterDirectory && !member.jobTitle.toLowerCase().includes("owner") ? (
              <span className="permission-chip permission-chip--alert">🛌 Owner Rest delegate</span>
            ) : null}
          </div>
        </div>
        <span className="chip">Live access from your staff record</span>
      </div>

      <div className="crop-tabs sub-tabs staff-tabs" role="tablist" aria-label="My workspace">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={`crop-tab ${tab === entry.id ? "crop-tab--active" : ""}`}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === "week" ? (
        <>
          <div className="target-grid staff-week-grid">
            {targetKind !== "remittance" ? (
              <article className="card weekly-target-card">
                <div className="card-head">
                  <h3>Weekly farm targets</h3>
                  <span className="card-kicker">Week {week} · counts only</span>
                </div>
                <div className="weekly-target-metrics">
                  <div>
                    <span className="summary-label">Boxes planted</span>
                    <span className="summary-value">{weekPoint.planted}</span>
                    <span className="summary-sub">of {target?.weeklyBoxesPlantedTarget ?? 0}</span>
                  </div>
                  <div>
                    <span className="summary-label">Harvest boxes</span>
                    <span className="summary-value">{weekPoint.harvestBoxes}</span>
                    <span className="summary-sub">of {target?.weeklyHarvestBoxesTarget ?? 0}</span>
                  </div>
                  <div>
                    <span className="summary-label">Active slots</span>
                    <span className="summary-value">{activeSlots}</span>
                    <span className="summary-sub">of {target?.activeSlotsTarget ?? 0}</span>
                  </div>
                </div>
                <p className={`target-pill target-pill--${statusFor(weekPoint.planted, target?.weeklyBoxesPlantedTarget ?? 0)}`}>
                  <span aria-hidden="true">
                    {statusFor(weekPoint.planted, target?.weeklyBoxesPlantedTarget ?? 0) === "on-track"
                      ? "🟢"
                      : statusFor(weekPoint.planted, target?.weeklyBoxesPlantedTarget ?? 0) === "warning"
                        ? "🟡"
                        : "🔴"}
                  </span>
                  Planting {target?.weeklyBoxesPlantedTarget ? Math.round((weekPoint.planted / target.weeklyBoxesPlantedTarget) * 100) : 0}% of target
                </p>
              </article>
            ) : null}

            {targetKind !== "farm" ? (
              <article className="card weekly-target-card">
                <div className="card-head">
                  <h3>Weekly net remittance</h3>
                  <span className="card-kicker">GH₵ · week of {formatPlantedDate(assetWeekStart(today))}</span>
                </div>
                <div className="weekly-target-metrics">
                  <div>
                    <span className="summary-label">Remitted</span>
                    <span className="summary-value">{formatCurrency(remittance.actual)}</span>
                    <span className="summary-sub">of {formatCurrency(remittance.target)}</span>
                  </div>
                  <div>
                    <span className="summary-label">Purchase credit</span>
                    <span className="summary-value">{formatCurrency(remittance.credit)}</span>
                    <span className="summary-sub">{remittance.split ? "cleared — shares active" : "still being repaid"}</span>
                  </div>
                  <div>
                    <span className="summary-label">10% maintenance reserve</span>
                    <span className="summary-value">{formatCurrency(remittance.reserve)}</span>
                    <span className="summary-sub">ring-fenced for upkeep</span>
                  </div>
                </div>
                {targetKind === "combined" ? (
                  <p className="dash-note">
                    Overall farm week: {weekPoint.planted} boxes planted, {weekPoint.harvestBoxes} harvested,{" "}
                    {formatCurrency(weekPoint.revenue)} sales.
                  </p>
                ) : null}
              </article>
            ) : null}
          </div>

          <article className="card">
            <div className="card-head">
              <h3>Scheduled team tasks</h3>
              <span className="card-kicker">
                {permissions.teamTasks ? "30-minute duplicate guard" : "View only"}
              </span>
            </div>
            {tasks.length === 0 ? (
              <p className="log-empty log-empty--flush">No team tasks are scheduled for this week.</p>
            ) : (
              <ul className="target-todos team-task-list">
                {tasks.map((task) => {
                  const latest = [...targets.teamCheckIns]
                    .filter((entry) => entry.taskId === task.id)
                    .sort((a, b) => b.at.localeCompare(a.at))[0];
                  const done = targets.doneTasks.includes(task.id);
                  return (
                    <li key={task.id} className={`target-todo ${done ? "target-todo--done" : ""}`}>
                      <div className="target-todo-body">
                        <p className="target-todo-title">{task.title}</p>
                        <p className="target-todo-detail">{task.detail}</p>
                        {latest ? (
                          <p className={`team-checkin team-checkin--${latest.kind}`}>
                            {latest.kind === "completed" ? "✅ Completed" : "🤝 Co-worked"} by{" "}
                            {latest.staffName} at {formatLoggedAt(latest.at)}
                          </p>
                        ) : (
                          <p className="team-checkin team-checkin--none">Not checked in yet</p>
                        )}
                        {checkMessage?.taskId === task.id ? (
                          <p className={checkMessage.ok ? "save-note" : "wallet-warning"}>
                            {checkMessage.text}
                          </p>
                        ) : null}
                        {permissions.teamTasks ? (
                          <div className="team-task-actions">
                            <button
                              type="button"
                              className="button-primary button-ghost--small"
                              onClick={() => checkIn(task.id, "completed")}
                            >
                              ✅ Mark completed
                            </button>
                            <button
                              type="button"
                              className="button-ghost button-ghost--small"
                              onClick={() => checkIn(task.id, "present")}
                            >
                              🤝 Mark me present
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </>
      ) : null}

      {tab === "payslips" ? (
        <>
          {member.jobTitle.toLowerCase().includes("driver") ? (
            <p className="wallet-warning">
              You are paid by commission deducted before each Aboboyaa remittance, so you do not
              receive a company payroll salary. Your ⭐ partner share is kept separately.
            </p>
          ) : null}
          <StaffPayslips member={member} payslips={payslips} farm={farm} />
          <p className="field-hint">
            Agreed pay this month:{" "}
            {formatCurrency(salaryForMonth(member, monthKey()))}
            {alreadyPaid(payslips, member.id, monthKey())
              ? ` · paid ${formatMonth(monthKey())}`
              : member.salaryStatus === "approved"
                ? " · approved"
                : " · pending owner approval"}
          </p>
        </>
      ) : null}

      {tab === "logs" ? (
        <OpsLogsPanel
          member={member}
          allowedKinds={allowedKinds}
          crops={crops}
          logs={opsLogs}
          onAdd={onAddOpsLog}
          onRemove={onRemoveOpsLog}
        />
      ) : null}

      {tab === "expenses" ? (
        <StaffExpensePanel member={member} expenses={expenses} onAdd={onAddExpense} />
      ) : null}

      {tab === "orders" ? (
        <OrdersPanel member={member} crops={crops} orders={orders} onAdd={onAddOrder} onRemove={onRemoveOrder} />
      ) : null}

      {tab === "asset" && asset ? (
        <article className="card">
          <div className="card-head">
            <h3>
              {asset.emoji} {asset.name} — daily net remittance
            </h3>
            <span className="card-kicker">
              {remittance.split ? "Credit cleared · 30/30/30/10 split active" : "Credit still outstanding"}
            </span>
          </div>
          <p className="dash-note">
            Deduct your commission before remitting. Only the 10% maintenance reserve may be spent
            on upkeep — anything above it needs an owner-approved loan.
          </p>
          <AssetRemittanceForm member={member} asset={asset} onLog={onLogAssetSale} />
          <div className="sales-table-wrap">
            <table className="sales-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Target</th>
                  <th scope="col" className="num">
                    Net remitted
                  </th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {remittance.entries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="sales-empty">
                      No remittance logged this week yet.
                    </td>
                  </tr>
                ) : (
                  remittance.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="sale-date">{formatPlantedDate(entry.date)}</td>
                      <td>{formatCurrency(entry.target)}</td>
                      <td className="num sale-total">{formatCurrency(entry.actual)}</td>
                      <td className="expense-notes">{entry.notes || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      ) : null}

      {tab === "financials" ? (
        <MasterFinancials sales={sales} expenses={expenses} ledger={ledger} />
      ) : null}
    </section>
  );
}

function OpsLogsPanel({
  member,
  allowedKinds,
  crops,
  logs,
  onAdd,
  onRemove,
}: {
  member: Staff;
  allowedKinds: OpsLogKind[];
  crops: Crop[];
  logs: OpsLogEntry[];
  onAdd: (input: Omit<OpsLogEntry, "id" | "loggedAt">) => void;
  onRemove: (id: string) => void;
}) {
  const [kind, setKind] = useState<OpsLogKind>(allowedKinds[0] ?? "crop");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [quantity, setQuantity] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [cropId, setCropId] = useState(crops[0]?.id ?? "");
  const visible = logs.filter((entry) => allowedKinds.includes(entry.kind)).slice().reverse();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) return;
    onAdd({
      kind,
      date,
      cropId,
      title: title.trim(),
      details: details.trim(),
      quantity,
      loggedBy: member.name,
    });
    setTitle("");
    setDetails("");
    setQuantity(0);
  }

  return (
    <div className="entry-grid">
      <article className="card">
        <div className="card-head">
          <h3>Log a team record</h3>
          <span className="card-kicker">{member.jobTitle}</span>
        </div>
        <form className="stack-form" onSubmit={submit}>
          {allowedKinds.length > 1 ? (
            <div className="field">
              <div className="field-label">
                <label htmlFor="ops-kind">Record type</label>
              </div>
              <select
                id="ops-kind"
                className="select-input"
                value={kind}
                onChange={(event) => setKind(event.target.value as OpsLogKind)}
              >
                {allowedKinds.map((entry) => (
                  <option key={entry} value={entry}>
                    {OPS_LABELS[entry]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="field">
            <div className="field-label">
              <label htmlFor="ops-title">What happened</label>
            </div>
            <input
              id="ops-title"
              type="text"
              className="text-input"
              value={title}
              maxLength={100}
              placeholder="e.g. Nutrient batch EC 1.8 mixed for lettuce"
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <div className="field-label">
                <label htmlFor="ops-date">Date</label>
              </div>
              <input
                id="ops-date"
                type="date"
                className="date-input"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="ops-qty">Boxes / people</label>
              </div>
              <NumberInput id="ops-qty" value={quantity} min={0} max={100000} onChange={setQuantity} ariaLabel="Quantity" />
            </div>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="ops-crop">Crop</label>
            </div>
            <select
              id="ops-crop"
              className="select-input"
              value={cropId}
              onChange={(event) => setCropId(event.target.value)}
            >
              <option value="">Not crop-specific</option>
              {crops.map((crop) => (
                <option key={crop.id} value={crop.id}>
                  {crop.emoji} {crop.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="ops-details">Details</label>
            </div>
            <textarea
              id="ops-details"
              className="text-input"
              rows={3}
              value={details}
              maxLength={400}
              onChange={(event) => setDetails(event.target.value)}
            />
          </div>
          <button type="submit" className="button-primary button-primary--block" disabled={!title.trim()}>
            Save record
          </button>
        </form>
      </article>

      <article className="card">
        <div className="card-head">
          <h3>Recent team records</h3>
          <span className="card-kicker">{visible.length} entries</span>
        </div>
        {visible.length === 0 ? (
          <p className="log-empty log-empty--flush">No records logged yet.</p>
        ) : (
          <ul className="ops-log-list">
            {visible.slice(0, 20).map((entry) => (
              <li key={entry.id}>
                <div className="ops-log-head">
                  <span className="expense-category">{OPS_LABELS[entry.kind]}</span>
                  <span className="card-kicker">{formatPlantedDate(entry.date)}</span>
                </div>
                <p className="target-todo-title">{entry.title}</p>
                {entry.details ? <p className="target-todo-detail">{entry.details}</p> : null}
                <p className="target-milestone-meta">
                  {entry.loggedBy}
                  {entry.quantity > 0 ? ` · ${entry.quantity}` : ""}
                  {entry.cropId ? ` · ${cropLabel(entry.cropId, crops)}` : ""}
                </p>
                {entry.loggedBy === member.name ? (
                  <button type="button" className="link-button link-button--danger" onClick={() => onRemove(entry.id)}>
                    Delete
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </article>
    </div>
  );
}

function StaffExpensePanel({
  member,
  expenses,
  onAdd,
}: {
  member: Staff;
  expenses: Expense[];
  onAdd: (input: ExpenseInput) => void;
}) {
  const [category, setCategory] = useState(DEFAULT_EXPENSE_CATEGORIES[0]);
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState("");
  const mine = expenses.filter((expense) => expense.submittedBy === member.name).slice().reverse();
  const pending = mine.filter((expense) => expense.approval === "pending");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount <= 0) return;
    onAdd({
      category,
      item: item.trim(),
      amount,
      datePurchased: date,
      notes: notes.trim(),
      branchId: member.branchId,
      walletId: undefined,
      nutrient: category.toLowerCase().includes("nutrient"),
    });
    setItem("");
    setAmount(0);
    setNotes("");
  }

  return (
    <div className="entry-grid">
      <article className="card">
        <div className="card-head">
          <h3>Submit a farm expense</h3>
          <span className="card-kicker">≤ GH₵ 50 auto-approved</span>
        </div>
        <form className="stack-form" onSubmit={submit}>
          <div className="field">
            <div className="field-label">
              <label htmlFor="staff-expense-category">Category</label>
            </div>
            <select
              id="staff-expense-category"
              className="select-input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {DEFAULT_EXPENSE_CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="staff-expense-item">Item</label>
            </div>
            <input
              id="staff-expense-item"
              type="text"
              className="text-input"
              value={item}
              maxLength={80}
              onChange={(event) => setItem(event.target.value)}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <div className="field-label">
                <label htmlFor="staff-expense-amount">Amount</label>
                <span className="field-hint">GH₵</span>
              </div>
              <NumberInput
                id="staff-expense-amount"
                value={amount}
                min={0}
                max={100000}
                onChange={setAmount}
                ariaLabel="Expense amount"
              />
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="staff-expense-date">Date</label>
              </div>
              <input
                id="staff-expense-date"
                type="date"
                className="date-input"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="staff-expense-notes">Notes</label>
            </div>
            <input
              id="staff-expense-notes"
              type="text"
              className="text-input"
              value={notes}
              maxLength={120}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          {amount > 50 ? (
            <p className="wallet-warning">
              Amounts above GH₵ 50 wait for owner review and stay out of the wallets until
              approved.
            </p>
          ) : null}
          <button type="submit" className="button-primary button-primary--block" disabled={amount <= 0}>
            Submit expense
          </button>
        </form>
      </article>

      <article className="card">
        <div className="card-head">
          <h3>My submissions</h3>
          <span className="card-kicker">
            {mine.length} entries · {pending.length} awaiting review
          </span>
        </div>
        {mine.length === 0 ? (
          <p className="log-empty log-empty--flush">Nothing submitted yet.</p>
        ) : (
          <ul className="ops-log-list">
            {mine.slice(0, 15).map((expense) => (
              <li key={expense.id}>
                <div className="ops-log-head">
                  <span className="expense-category">{expense.category}</span>
                  <span className="card-kicker">{formatPlantedDate(expense.datePurchased)}</span>
                </div>
                <p className="target-todo-title">
                  {expense.item || expense.category} · {formatCurrency(expense.amount)}
                </p>
                <p className="target-milestone-meta">
                  {expense.approval === "pending" ? "🟡 Pending owner review" : "✅ Approved"}
                  {expense.notes ? ` · ${expense.notes}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </article>
    </div>
  );
}

function OrdersPanel({
  member,
  crops,
  orders,
  onAdd,
  onRemove,
}: {
  member: Staff;
  crops: Crop[];
  orders: CustomerOrder[];
  onAdd: (input: Omit<CustomerOrder, "id" | "loggedAt">) => void;
  onRemove: (id: string) => void;
}) {
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [cropId, setCropId] = useState(crops[0]?.id ?? "");
  const [boxes, setBoxes] = useState(0);
  const [note, setNote] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerName.trim()) return;
    onAdd({
      date: todayIso(),
      customerName: customerName.trim(),
      phone: phone.trim(),
      cropId,
      boxes,
      note: note.trim(),
      loggedBy: member.name,
    });
    setCustomerName("");
    setPhone("");
    setBoxes(0);
    setNote("");
  }

  return (
    <div className="entry-grid">
      <article className="card">
        <div className="card-head">
          <h3>Log a customer order</h3>
          <span className="card-kicker">Phone numbers stay masked</span>
        </div>
        <form className="stack-form" onSubmit={submit}>
          <div className="field">
            <div className="field-label">
              <label htmlFor="order-name">Customer</label>
            </div>
            <input
              id="order-name"
              type="text"
              className="text-input"
              value={customerName}
              maxLength={60}
              onChange={(event) => setCustomerName(event.target.value)}
            />
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="order-phone">Phone</label>
              <span className="field-hint">Masked in the list</span>
            </div>
            <input
              id="order-phone"
              type="tel"
              className="text-input"
              value={phone}
              maxLength={20}
              onChange={(event) => setPhone(event.target.value)}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <div className="field-label">
                <label htmlFor="order-crop">Crop</label>
              </div>
              <select
                id="order-crop"
                className="select-input"
                value={cropId}
                onChange={(event) => setCropId(event.target.value)}
              >
                {crops.map((crop) => (
                  <option key={crop.id} value={crop.id}>
                    {crop.emoji} {crop.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="order-boxes">Boxes</label>
              </div>
              <NumberInput id="order-boxes" value={boxes} min={0} max={100000} onChange={setBoxes} ariaLabel="Boxes ordered" />
            </div>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="order-note">Note</label>
            </div>
            <input
              id="order-note"
              type="text"
              className="text-input"
              value={note}
              maxLength={120}
              placeholder="Delivery day or special request"
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <button type="submit" className="button-primary button-primary--block" disabled={!customerName.trim()}>
            Save order
          </button>
        </form>
      </article>

      <article className="card">
        <div className="card-head">
          <h3>Order book</h3>
          <span className="card-kicker">{orders.length} orders</span>
        </div>
        {orders.length === 0 ? (
          <p className="log-empty log-empty--flush">No orders logged yet.</p>
        ) : (
          <div className="sales-table-wrap">
            <table className="sales-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Crop</th>
                  <th scope="col" className="num">
                    Boxes
                  </th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {[...orders].reverse().map((order) => (
                  <tr key={order.id}>
                    <td className="sale-date">{formatPlantedDate(order.date)}</td>
                    <td>{order.customerName}</td>
                    <td>{maskPhone(order.phone)}</td>
                    <td>{cropLabel(order.cropId, crops)}</td>
                    <td className="num">{order.boxes}</td>
                    <td className="expense-notes">{order.note || "—"}</td>
                    {order.loggedBy === member.name ? (
                      <td>
                        <button type="button" className="link-button link-button--danger" onClick={() => onRemove(order.id)}>
                          Delete
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
}

function AssetRemittanceForm({
  member,
  asset,
  onLog,
}: {
  member: Staff;
  asset: RevenueAsset;
  onLog: (
    id: string,
    input: { date: string; driverName: string; target: number; actual: number; notes: string },
  ) => void;
}) {
  const [date, setDate] = useState(accraTodayIso());
  const [target, setTarget] = useState(asset.defaultDailyTarget);
  const [actual, setActual] = useState(0);
  const [notes, setNotes] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (actual <= 0) return;
    onLog(asset.id, { date, driverName: member.name, target, actual, notes: notes.trim() });
    setActual(0);
    setNotes("");
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <div className="field-row">
        <div className="field">
          <div className="field-label">
            <label htmlFor="remit-date">Remittance date</label>
          </div>
          <input
            id="remit-date"
            type="date"
            className="date-input"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <div className="field">
          <div className="field-label">
            <label htmlFor="remit-target">Daily target</label>
            <span className="field-hint">GH₵</span>
          </div>
          <NumberInput id="remit-target" value={target} min={0} max={100000} onChange={setTarget} ariaLabel="Daily target" />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <div className="field-label">
            <label htmlFor="remit-actual">Net remitted</label>
            <span className="field-hint">after your commission</span>
          </div>
          <NumberInput id="remit-actual" value={actual} min={0} max={100000} onChange={setActual} ariaLabel="Net amount remitted" />
        </div>
        <div className="field">
          <div className="field-label">
            <label htmlFor="remit-notes">Notes</label>
          </div>
          <input
            id="remit-notes"
            type="text"
            className="text-input"
            value={notes}
            maxLength={120}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </div>
      <button type="submit" className="button-primary button-primary--block" disabled={actual <= 0}>
        Log remittance
      </button>
    </form>
  );
}

function MasterFinancials({
  sales,
  expenses,
  ledger,
}: {
  sales: Sale[];
  expenses: Expense[];
  ledger: WalletLedgerEntry[];
}) {
  const customers = groupByCustomer(sales);
  const revenue = completedSalesTotal(sales);
  return (
    <div className="entry-grid">
      <article className="card">
        <div className="card-head">
          <h3>Full financials</h3>
          <span className="card-kicker">Owner / delegate access</span>
        </div>
        <div className="sales-summary salary-summary">
          {ledger.map((wallet) => (
            <div key={wallet.id} className="summary-stat">
              <span className="summary-label">{wallet.name}</span>
              <span className="summary-value">{formatCurrency(wallet.balance)}</span>
              <span className="summary-sub">{formatCurrency(wallet.funded)} funded</span>
            </div>
          ))}
        </div>
        <p className="dash-note">
          Completed sales {formatCurrency(revenue)} · {expenses.length} expense entries ·{" "}
          {customers.length} customer accounts.
        </p>
      </article>

      <article className="card">
        <div className="card-head">
          <h3>Master customer directory</h3>
          <span className="card-kicker">{customers.length} accounts</span>
        </div>
        <div className="sales-table-wrap">
          <table className="sales-table">
            <thead>
              <tr>
                <th scope="col">Customer</th>
                <th scope="col">Contact</th>
                <th scope="col" className="num">
                  Orders
                </th>
                <th scope="col" className="num">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sales-empty">
                    No customers yet.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr key={customer.key}>
                    <td>{customer.name}</td>
                    <td>{customer.contact || "—"}</td>
                    <td className="num">{customer.totals.count}</td>
                    <td className="num sale-total">{formatCurrency(customer.totals.totalSales)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
