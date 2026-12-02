import { useMemo, useState, type FormEvent } from "react";
import NumberInput from "./NumberInput";
import FishClientReceipts from "./FishClientReceipts";
import RecordAnalytics from "./RecordAnalytics";
import {
  DEFAULT_FISH_EXPENSE_ITEMS,
  FISH_DIVISIONS,
  fishBatchEstimatedEggs,
  fishBatchNotifications,
  fishGrowoutNotifications,
  fishGrowoutNotificationsUpcoming,
  fishNotificationsUpcoming,
  fishRuleDescription,
  fishRuleMode,
  fishSaleTotal,
  fishSalesSummary,
  fishTypeIsTilapia,
  fishUnitLabel,
  formatCount,
  formatCurrency,
  formatPlantedDate,
  paymentStatus,
  paymentStatusLabel,
  round2,
  todayIso,
  totalFishExpenses,
  type FishDivision,
  type FishExpense,
  type FishExpenseInput,
  type FishGrowoutBatch,
  type FishGrowoutBatchInput,
  type FishHatcheryBatch,
  type FishHatcheryBatchInput,
  type FishNotificationRule,
  type FishSale,
  type FishSaleInput,
  type FishSaleUnit,
} from "../types";

export type FishTab = "hatchery" | "grow-out" | "sales" | "expenses";

export const FISH_TABS: { id: FishTab; label: string; icon: string }[] = [
  { id: "hatchery", label: "Hatchery", icon: "🥚" },
  { id: "grow-out", label: "Grow-out", icon: "🐟" },
  { id: "sales", label: "Sales & credit", icon: "₵" },
  { id: "expenses", label: "Expenses", icon: "🧮" },
];

type Props = {
  tab: FishTab;
  onTabChange: (tab: FishTab) => void;
  /** Team members may only open the sections their farm switches allow. */
  allowedTabs: FishTab[];
  /** Fish arms whose sales and credit this account may see. */
  salesDivisions: FishDivision[];
  fishTypes: string[];
  hatchery: FishHatcheryBatch[];
  growout: FishGrowoutBatch[];
  sales: FishSale[];
  expenses: FishExpense[];
  isAdmin: boolean;
  onAddFishType: (name: string) => void;
  onAddHatcheryBatch: (input: FishHatcheryBatchInput) => void;
  onRemoveHatcheryBatch: (id: string) => void;
  onAddGrowoutBatch: (input: FishGrowoutBatchInput) => void;
  onRemoveGrowoutBatch: (id: string) => void;
  onAddSale: (input: FishSaleInput) => void;
  onRemoveSale: (id: string) => void;
  onReceivePayment: (id: string, amount: number) => void;
  onAddExpense: (input: FishExpenseInput) => void;
  onRemoveExpense: (id: string) => void;
  onOpenReceipt: (saleId: string) => void;
  /** Client receipts stay available in the hatchery and grow-out sections too. */
  onOpenClientReceipt: (division: FishDivision, customerKey: string) => void;
};

/** Starting reminder days for a new batch; each keeps its own message. */
function defaultNotifications(): FishNotificationRule[] {
  return [
    { day: 7, message: "" },
    { day: 14, message: "" },
    { day: 21, message: "" },
  ];
}

const FISH_WEEKDAYS: { day: number; short: string; label: string }[] = [
  { day: 0, short: "Sun", label: "Sunday" },
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
];

/**
 * Reminder rules, shared by hatchery and grow-out batches. Each rule can fire
 * on a fixed day after the start date (day 7, day 21…), on chosen weekdays, or
 * every few days from the start.
 */
function NotificationRulesEditor({
  rules,
  onChange,
}: {
  rules: FishNotificationRule[];
  onChange: (rules: FishNotificationRule[]) => void;
}) {
  function changeRule(index: number, patch: Partial<FishNotificationRule>) {
    onChange(rules.map((rule, position) => (position === index ? { ...rule, ...patch } : rule)));
  }

  function setMode(index: number, mode: "age" | "weekdays" | "interval") {
    const rule = rules[index];
    if (mode === "age") {
      changeRule(index, { days: undefined, intervalDays: undefined });
      return;
    }
    if (mode === "weekdays") {
      changeRule(index, { days: rule.days?.length ? rule.days : [1], intervalDays: undefined });
      return;
    }
    changeRule(index, {
      days: undefined,
      intervalDays: rule.intervalDays && rule.intervalDays > 1 ? rule.intervalDays : 7,
    });
  }

  function addRule() {
    const lastDay = rules.reduce((latest, rule) => Math.max(latest, Number(rule.day) || 0), 0);
    onChange([...rules, { day: lastDay + 7, message: "" }]);
  }

  function removeRule(index: number) {
    onChange(rules.filter((_, position) => position !== index));
  }

  return (
    <div className="field">
      <div className="field-label">
        <label>Notification days</label>
        <button type="button" className="link-button" onClick={addRule}>
          + Add reminder
        </button>
      </div>
      <p className="field-hint field-hint--block">
        Fire on fixed days after the start date (e.g. day 7 and day 21), on chosen weekdays, or
        every few days. Recurring reminders repeat for a year from the start date.
      </p>
      {rules.length === 0 ? (
        <p className="field-hint">No notification days set.</p>
      ) : (
        <ul className="notification-rules">
          {rules.map((rule, index) => {
            const mode = fishRuleMode(rule);
            return (
              <li key={`${index}-${fishRuleDescription(rule)}`} className="notification-rule">
                <div className="notification-rule-row">
                  <span className="notification-rule-day">{fishRuleDescription(rule)}</span>
                  <button
                    type="button"
                    className="link-button link-button--danger"
                    onClick={() => removeRule(index)}
                  >
                    Remove
                  </button>
                </div>
                <div className="task-mode-row" role="group" aria-label="Reminder schedule type">
                  <button
                    type="button"
                    className={`chip-button ${mode === "age" ? "chip-button--on" : ""}`}
                    onClick={() => setMode(index, "age")}
                  >
                    Day after start
                  </button>
                  <button
                    type="button"
                    className={`chip-button ${mode === "weekdays" ? "chip-button--on" : ""}`}
                    onClick={() => setMode(index, "weekdays")}
                  >
                    Weekdays
                  </button>
                  <button
                    type="button"
                    className={`chip-button ${mode === "interval" ? "chip-button--on" : ""}`}
                    onClick={() => setMode(index, "interval")}
                  >
                    Recurring days
                  </button>
                </div>
                {mode === "age" ? (
                  <div className="notification-rule-row">
                    <span className="notification-rule-day">Day</span>
                    <NumberInput
                      value={rule.day}
                      onChange={(day) => changeRule(index, { day })}
                      min={0}
                      max={3650}
                      ariaLabel={`Notification day ${index + 1}`}
                    />
                    <span className="field-hint">after the start date</span>
                  </div>
                ) : mode === "weekdays" ? (
                  <div className="weekday-row">
                    {FISH_WEEKDAYS.map((weekday) => {
                      const days = rule.days ?? [];
                      const on = days.includes(weekday.day);
                      return (
                        <button
                          key={weekday.day}
                          type="button"
                          className={`weekday-chip ${on ? "weekday-chip--on" : ""}`}
                          aria-pressed={on}
                          title={weekday.label}
                          onClick={() =>
                            changeRule(index, {
                              days: on
                                ? days.filter((day) => day !== weekday.day)
                                : [...days, weekday.day],
                            })
                          }
                        >
                          {weekday.short}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="notification-rule-row">
                    <span className="notification-rule-day">Every</span>
                    <NumberInput
                      value={rule.intervalDays ?? 7}
                      onChange={(intervalDays) => changeRule(index, { intervalDays })}
                      min={2}
                      max={365}
                      ariaLabel={`Repeat every how many days, reminder ${index + 1}`}
                    />
                    <span className="field-hint">days from the start date</span>
                  </div>
                )}
                <textarea
                  className="text-input text-area"
                  rows={2}
                  value={rule.message}
                  placeholder="What should this reminder say?"
                  aria-label={`Message for reminder ${index + 1}`}
                  onChange={(event) => changeRule(index, { message: event.target.value })}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Hatchery and grow-out batches, fish sales with credit, and fish costs. */
export default function FishFarmPanel({
  tab,
  onTabChange,
  allowedTabs,
  salesDivisions,
  fishTypes,
  hatchery,
  growout,
  sales,
  expenses,
  isAdmin,
  onAddFishType,
  onAddHatcheryBatch,
  onRemoveHatcheryBatch,
  onAddGrowoutBatch,
  onRemoveGrowoutBatch,
  onAddSale,
  onRemoveSale,
  onReceivePayment,
  onAddExpense,
  onRemoveExpense,
  onOpenReceipt,
  onOpenClientReceipt,
}: Props) {
  // Sales are granted per fish arm, so each account only sees the arms it holds.
  const salesInScope = useMemo(
    () => sales.filter((sale) => salesDivisions.includes(sale.division)),
    [sales, salesDivisions],
  );
  const salesSummary = useMemo(() => fishSalesSummary(salesInScope), [salesInScope]);
  const outstanding = salesInScope.filter((sale) => sale.creditAmount > 0);
  const visibleTabs = FISH_TABS.filter((item) => allowedTabs.includes(item.id));
  // A section the account may not open never renders, even if it was selected before.
  const activeTab: FishTab = allowedTabs.includes(tab) ? tab : visibleTabs[0]?.id ?? "hatchery";

  return (
    <section className="poultry-module" aria-label="Fish farm">
      <div className="panel-head poultry-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🐟
          </span>
          <div>
            <h2 className="panel-title">Fish farm</h2>
            <p className="panel-sub">
              {allowedTabs.includes("sales")
                ? "Hatchery batches, grow-out ponds, fish sales with cash and credit, and fish costs."
                : "Hatchery batches, grow-out ponds, stocking counts and reminders."}
            </p>
          </div>
        </div>
        <div className="poultry-tabs" role="tablist" aria-label="Fish farm sections">
          {visibleTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeTab === item.id}
              className="poultry-tab"
              onClick={() => onTabChange(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="poultry-body">
        {activeTab === "hatchery" ? (
          <FishHatchery
            fishTypes={fishTypes}
            batches={hatchery}
            isAdmin={isAdmin}
            onAddFishType={onAddFishType}
            onAdd={onAddHatcheryBatch}
            onRemove={onRemoveHatcheryBatch}
          />
        ) : activeTab === "grow-out" ? (
          <FishGrowout
            fishTypes={fishTypes}
            batches={growout}
            isAdmin={isAdmin}
            onAddFishType={onAddFishType}
            onAdd={onAddGrowoutBatch}
            onRemove={onRemoveGrowoutBatch}
          />
        ) : activeTab === "sales" ? (
          <FishSales
            fishTypes={fishTypes}
            hatchery={hatchery}
            growout={growout}
            divisions={salesDivisions}
            sales={salesInScope}
            summary={salesSummary}
            outstanding={outstanding}
            isAdmin={isAdmin}
            onAdd={onAddSale}
            onRemove={onRemoveSale}
            onReceivePayment={onReceivePayment}
            onOpenReceipt={onOpenReceipt}
          />
        ) : (
          <FishExpenses
            hatchery={hatchery}
            growout={growout}
            expenses={expenses}
            isAdmin={isAdmin}
            onAdd={onAddExpense}
            onRemove={onRemoveExpense}
          />
        )}

        {activeTab === "hatchery" || activeTab === "grow-out" ? (
          <FishClientReceipts
            sales={salesInScope.filter((sale) => sale.division === activeTab)}
            division={activeTab}
            onGenerate={(customerKey) => onOpenClientReceipt(activeTab, customerKey)}
          />
        ) : null}
      </div>
    </section>
  );
}

/* Hatchery ---------------------------------------------------------------- */

function FishHatchery({
  fishTypes,
  batches,
  isAdmin,
  onAddFishType,
  onAdd,
  onRemove,
}: {
  fishTypes: string[];
  batches: FishHatcheryBatch[];
  isAdmin: boolean;
  onAddFishType: (name: string) => void;
  onAdd: (input: FishHatcheryBatchInput) => void;
  onRemove: (id: string) => void;
}) {
  const today = todayIso();
  const [draft, setDraft] = useState({
    name: "",
    fishType: "Catfish",
    femaleWeightGrams: 0,
    femaleCount: 0,
    startDate: today,
    hormoneDate: "",
    notifications: defaultNotifications(),
    notes: "",
  });
  const [newType, setNewType] = useState("");
  const [typeFormOpen, setTypeFormOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const tilapia = fishTypeIsTilapia(draft.fishType);
  const estimate = tilapia ? 0 : fishBatchEstimatedEggs(draft);
  const upcoming = useMemo(() => fishNotificationsUpcoming(batches, today, 8), [batches, today]);

  const ordered = useMemo(
    () => [...batches].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [batches],
  );
  const totalEggs = batches.reduce((sum, batch) => sum + fishBatchEstimatedEggs(batch), 0);
  const females = batches.reduce((sum, batch) => sum + batch.femaleCount, 0);

  function change(patch: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.startDate) return;
    onAdd({
      name: draft.name.trim(),
      fishType: draft.fishType,
      femaleWeightGrams: draft.femaleWeightGrams,
      femaleCount: draft.femaleCount,
      startDate: draft.startDate,
      hormoneDate: draft.hormoneDate,
      notifications: draft.notifications,
      notes: draft.notes,
    });
    setDraft({
      name: "",
      fishType: draft.fishType,
      femaleWeightGrams: 0,
      femaleCount: 0,
      startDate: today,
      hormoneDate: "",
      notifications: defaultNotifications(),
      notes: "",
    });
    setSaved(true);
  }

  return (
    <>
      <article className="card">
          <div className="card-head">
            <h3>Record a hatchery batch</h3>
            <span className="card-kicker">New batch</span>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-hatch-name">Batch name</label>
              </div>
              <input
                id="fish-hatch-name"
                type="text"
                className="text-input"
                value={draft.name}
                maxLength={40}
                placeholder="e.g. Catfish set 4 · March"
                onChange={(event) => change({ name: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-hatch-type">Fish type</label>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setTypeFormOpen((open) => !open)}
                >
                  + Add type
                </button>
              </div>
              <select
                id="fish-hatch-type"
                className="select-input"
                value={draft.fishType}
                onChange={(event) => change({ fishType: event.target.value })}
              >
                {fishTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            {typeFormOpen ? (
              <div className="poultry-add-item">
                <input
                  type="text"
                  className="text-input"
                  value={newType}
                  maxLength={30}
                  placeholder="e.g. Oreochromis hybrids"
                  aria-label="New fish type"
                  onChange={(event) => setNewType(event.target.value)}
                />
                <button
                  type="button"
                  className="button-ghost button-ghost--small"
                  onClick={(event) => {
                    event.preventDefault();
                    const name = newType.trim();
                    if (!name) return;
                    onAddFishType(name);
                    change({ fishType: name });
                    setNewType("");
                    setTypeFormOpen(false);
                  }}
                  disabled={!newType.trim()}
                >
                  Add fish type
                </button>
              </div>
            ) : null}

            {tilapia ? (
              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="fish-hatch-hatch">Hatching date</label>
                  </div>
                  <input
                    id="fish-hatch-hatch"
                    type="date"
                    className="date-input"
                    value={draft.startDate}
                    onChange={(event) => change({ startDate: event.target.value })}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="fish-hatch-hormone">Hormone treatment</label>
                    <span className="field-hint">Optional</span>
                  </div>
                  <input
                    id="fish-hatch-hormone"
                    type="date"
                    className="date-input"
                    value={draft.hormoneDate}
                    onChange={(event) => change({ hormoneDate: event.target.value })}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="field-row">
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="fish-hatch-weight">Total female weight</label>
                      <span className="field-hint">grams</span>
                    </div>
                    <NumberInput
                      id="fish-hatch-weight"
                      value={draft.femaleWeightGrams}
                      onChange={(femaleWeightGrams) => change({ femaleWeightGrams })}
                      min={0}
                      max={10000000}
                      ariaLabel="Total female weight in grams"
                    />
                  </div>
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="fish-hatch-females">Females used</label>
                    </div>
                    <NumberInput
                      id="fish-hatch-females"
                      value={draft.femaleCount}
                      onChange={(femaleCount) => change({ femaleCount })}
                      min={0}
                      max={100000}
                      ariaLabel="Number of females used"
                    />
                  </div>
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="fish-hatch-start">Hatching commencement date</label>
                  </div>
                  <input
                    id="fish-hatch-start"
                    type="date"
                    className="date-input"
                    value={draft.startDate}
                    onChange={(event) => change({ startDate: event.target.value })}
                  />
                </div>
                <p className="field-hint field-hint--block">
                  Estimated eggs: <strong>{formatCount(estimate)}</strong> — one third of{" "}
                  {formatCount(draft.femaleWeightGrams)} g female weight × 500 eggs a kg.
                </p>
              </>
            )}

            <NotificationRulesEditor
              rules={draft.notifications}
              onChange={(notifications) => change({ notifications })}
            />
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-hatch-notes">Notes</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="fish-hatch-notes"
                className="text-input text-area"
                rows={2}
                value={draft.notes}
                onChange={(event) => change({ notes: event.target.value })}
              />
            </div>
            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!draft.name.trim() || !draft.startDate}
            >
              Save hatchery batch
            </button>
            {saved ? <p className="field-hint">Batch saved with its reminder schedule.</p> : null}
          </form>
        </article>

      <RecordAnalytics
        title="Hatchery analytics"
        kicker={`${formatCount(ordered.length)} ${ordered.length === 1 ? "batch" : "batches"}`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Hatchery batches</span>
              <span className="summary-value">{formatCount(batches.length)}</span>
              <span className="summary-sub">Each with its own reminders</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Estimated eggs</span>
              <span className="summary-value">{formatCount(totalEggs)}</span>
              <span className="summary-sub">Catfish brood stock only</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Females used</span>
              <span className="summary-value">{formatCount(females)}</span>
              <span className="summary-sub">Across recorded batches</span>
            </div>
            <div className="summary-stat summary-stat--credit">
              <span className="summary-label">Next reminder</span>
              <span className="summary-value">
                {upcoming[0] ? formatPlantedDate(upcoming[0].date) : "—"}
              </span>
              <span className="summary-sub">
                {upcoming[0]
                  ? `${upcoming[0].batchName} · day ${upcoming[0].day}`
                  : "No reminders set"}
              </span>
            </div>
          </div>
        }
        empty="No hatchery batches recorded yet."
        bars={ordered.map((batch) => {
          const eggs = fishBatchEstimatedEggs(batch);
          return {
            label: batch.name,
            value: eggs,
            display: fishTypeIsTilapia(batch.fishType) ? "—" : `${formatCount(eggs)} eggs`,
          };
        })}
        table={
          ordered.length === 0 ? (
            <p className="log-empty">No hatchery batches recorded yet.</p>
          ) : (
            <ul className="poultry-log-list">
              {ordered.map((batch) => {
                const eggs = fishBatchEstimatedEggs(batch);
                const reminders = fishBatchNotifications(batch);
                return (
                  <li key={batch.id} className="poultry-log-item">
                    <div className="poultry-log-head">
                      <span className="poultry-log-kind poultry-log-kind--eggs">{batch.name}</span>
                      <span className="poultry-log-count">{batch.fishType}</span>
                      <span className="poultry-log-date">
                        {batch.startDate ? formatPlantedDate(batch.startDate) : "No date"}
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
                      {fishTypeIsTilapia(batch.fishType)
                        ? `Hormone treatment ${
                            batch.hormoneDate ? formatPlantedDate(batch.hormoneDate) : "not recorded"
                          }`
                        : `${formatCount(batch.femaleCount)} females · ${formatCount(
                            batch.femaleWeightGrams,
                          )} g · about ${formatCount(eggs)} eggs`}
                    </p>
                    {reminders.length > 0 ? (
                      <>
                        <ul className="poultry-task-list poultry-task-list--compact">
                          {reminders.slice(0, 6).map((entry) => (
                            <li
                              key={`${entry.date}-${entry.day}`}
                              className="poultry-task poultry-task--info"
                            >
                              <span className="poultry-task-feed">
                                <strong>
                                  Day {entry.day} · {formatPlantedDate(entry.date)}
                                  {entry.date <= today ? " · due" : ""}
                                </strong>
                                <span>{entry.message}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                        {reminders.length > 6 ? (
                          <p className="field-hint">
                            + {reminders.length - 6} more reminders on this batch.
                          </p>
                        ) : null}
                      </>
                    ) : (
                      <p className="field-hint">No notification days set.</p>
                    )}
                    {batch.notes ? <p className="poultry-log-comment">{batch.notes}</p> : null}
                  </li>
                );
              })}
            </ul>
          )
        }
      />

      {upcoming.length > 0 ? (
        <article className="card">
          <div className="card-head">
            <h3>Coming up</h3>
            <span className="card-kicker">Hatchery reminders</span>
          </div>
          <ul className="poultry-log-list">
            {upcoming.map((entry) => (
              <li
                key={`${entry.batchId}-${entry.date}-${entry.day}`}
                className="poultry-log-item"
              >
                <div className="poultry-log-head">
                  <span className="poultry-log-kind poultry-log-kind--eggs">
                    {entry.batchName} · day {entry.day}
                  </span>
                  <span className="poultry-log-date">{formatPlantedDate(entry.date)}</span>
                </div>
                <p className="poultry-log-comment">{entry.message}</p>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
    </>
  );
}

/* Grow-out ---------------------------------------------------------------- */

function FishGrowout({
  fishTypes,
  batches,
  isAdmin,
  onAddFishType,
  onAdd,
  onRemove,
}: {
  fishTypes: string[];
  batches: FishGrowoutBatch[];
  isAdmin: boolean;
  onAddFishType: (name: string) => void;
  onAdd: (input: FishGrowoutBatchInput) => void;
  onRemove: (id: string) => void;
}) {
  const today = todayIso();
  const [draft, setDraft] = useState({
    name: "",
    fishType: "Catfish",
    stockedDate: today,
    quantity: 0,
    notifications: defaultNotifications(),
    notes: "",
  });
  const [newType, setNewType] = useState("");
  const [typeFormOpen, setTypeFormOpen] = useState(false);

  const ordered = useMemo(
    () =>
      [...batches].sort(
        (a, b) => b.stockedDate.localeCompare(a.stockedDate) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [batches],
  );
  const stocked = batches.reduce((sum, batch) => sum + batch.quantity, 0);
  const upcoming = useMemo(
    () => fishGrowoutNotificationsUpcoming(batches, today, 8),
    [batches, today],
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim()) return;
    onAdd(draft);
    setDraft({
      name: "",
      fishType: draft.fishType,
      stockedDate: today,
      quantity: 0,
      notifications: defaultNotifications(),
      notes: "",
    });
  }

  return (
    <>
      <article className="card">
          <div className="card-head">
            <h3>Record a grow-out batch</h3>
            <span className="card-kicker">New batch</span>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-grow-name">Batch name</label>
              </div>
              <input
                id="fish-grow-name"
                type="text"
                className="text-input"
                value={draft.name}
                maxLength={40}
                placeholder="e.g. Pond 2 · May stocking"
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-grow-type">Fish type</label>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setTypeFormOpen((open) => !open)}
                >
                  + Add type
                </button>
              </div>
              <select
                id="fish-grow-type"
                className="select-input"
                value={draft.fishType}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, fishType: event.target.value }))
                }
              >
                {fishTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            {typeFormOpen ? (
              <div className="poultry-add-item">
                <input
                  type="text"
                  className="text-input"
                  value={newType}
                  maxLength={30}
                  placeholder="Name the additional fish type"
                  aria-label="New fish type"
                  onChange={(event) => setNewType(event.target.value)}
                />
                <button
                  type="button"
                  className="button-ghost button-ghost--small"
                  disabled={!newType.trim()}
                  onClick={(event) => {
                    event.preventDefault();
                    const name = newType.trim();
                    if (!name) return;
                    onAddFishType(name);
                    setDraft((current) => ({ ...current, fishType: name }));
                    setNewType("");
                    setTypeFormOpen(false);
                  }}
                >
                  Add fish type
                </button>
              </div>
            ) : null}
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-grow-date">Stocking date</label>
                </div>
                <input
                  id="fish-grow-date"
                  type="date"
                  className="date-input"
                  value={draft.stockedDate}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, stockedDate: event.target.value }))
                  }
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-grow-qty">Fingerlings stocked</label>
                </div>
                <NumberInput
                  id="fish-grow-qty"
                  value={draft.quantity}
                  onChange={(quantity) => setDraft((current) => ({ ...current, quantity }))}
                  min={0}
                  max={9999999}
                  ariaLabel="Fingerlings stocked"
                />
              </div>
            </div>
            <NotificationRulesEditor
              rules={draft.notifications}
              onChange={(notifications) => setDraft((current) => ({ ...current, notifications }))}
            />
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-grow-notes">Notes</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="fish-grow-notes"
                className="text-input text-area"
                rows={2}
                value={draft.notes}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, notes: event.target.value }))
                }
              />
            </div>
            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!draft.name.trim()}
            >
              Save grow-out batch
            </button>
          </form>
        </article>

      <RecordAnalytics
        title="Grow-out analytics"
        kicker={`${formatCount(ordered.length)} ${ordered.length === 1 ? "batch" : "batches"}`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Grow-out batches</span>
              <span className="summary-value">{formatCount(batches.length)}</span>
              <span className="summary-sub">Ponds and cages in production</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Fish stocked</span>
              <span className="summary-value">{formatCount(stocked)}</span>
              <span className="summary-sub">Fingerlings placed</span>
            </div>
            <div className="summary-stat summary-stat--credit">
              <span className="summary-label">Next reminder</span>
              <span className="summary-value">
                {upcoming[0] ? formatPlantedDate(upcoming[0].date) : "—"}
              </span>
              <span className="summary-sub">
                {upcoming[0]
                  ? `${upcoming[0].batchName} · day ${upcoming[0].day}`
                  : "No reminders set"}
              </span>
            </div>
          </div>
        }
        empty="No grow-out batches recorded yet."
        bars={ordered.map((batch) => ({
          label: batch.name,
          value: batch.quantity,
          display: `${formatCount(batch.quantity)} fish`,
        }))}
        table={
          ordered.length === 0 ? (
            <p className="log-empty">No grow-out batches recorded yet.</p>
          ) : (
            <ul className="poultry-log-list">
              {ordered.map((batch) => (
                <li key={batch.id} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">{batch.name}</span>
                    <span className="poultry-log-count">{batch.fishType}</span>
                    <span className="poultry-log-date">
                      {batch.stockedDate ? `Stocked ${formatPlantedDate(batch.stockedDate)}` : ""}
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
                    {formatCount(batch.quantity)} fingerlings stocked
                  </p>
                  {fishGrowoutNotifications(batch).length > 0 ? (
                    <>
                      <ul className="poultry-task-list poultry-task-list--compact">
                        {fishGrowoutNotifications(batch)
                          .slice(0, 6)
                          .map((entry) => (
                            <li
                              key={`${entry.date}-${entry.day}`}
                              className="poultry-task poultry-task--info"
                            >
                              <span className="poultry-task-feed">
                                <strong>
                                  Day {entry.day} · {formatPlantedDate(entry.date)}
                                  {entry.date <= today ? " · due" : ""}
                                </strong>
                                <span>{entry.message}</span>
                              </span>
                            </li>
                          ))}
                      </ul>
                      {fishGrowoutNotifications(batch).length > 6 ? (
                        <p className="field-hint">
                          + {fishGrowoutNotifications(batch).length - 6} more reminders on this
                          batch.
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="field-hint">No notification days set.</p>
                  )}
                  {batch.notes ? <p className="poultry-log-comment">{batch.notes}</p> : null}
                </li>
              ))}
            </ul>
          )
        }
      />
    </>
  );
}

/* Sales & credit ---------------------------------------------------------- */

function FishSales({
  fishTypes,
  hatchery,
  growout,
  divisions,
  sales,
  summary,
  outstanding,
  isAdmin,
  onAdd,
  onRemove,
  onReceivePayment,
  onOpenReceipt,
}: {
  fishTypes: string[];
  hatchery: FishHatcheryBatch[];
  growout: FishGrowoutBatch[];
  /** Arms this account may record a sale from. */
  divisions: FishDivision[];
  sales: FishSale[];
  summary: ReturnType<typeof fishSalesSummary>;
  outstanding: FishSale[];
  isAdmin: boolean;
  onAdd: (input: FishSaleInput) => void;
  onRemove: (id: string) => void;
  onReceivePayment: (id: string, amount: number) => void;
  onOpenReceipt: (saleId: string) => void;
}) {
  const today = todayIso();
  const batches = [
    ...(divisions.includes("hatchery")
      ? hatchery.map((batch) => ({
          key: `hatchery|${batch.id}`,
          name: batch.name,
          fishType: batch.fishType,
          division: "hatchery" as FishDivision,
        }))
      : []),
    ...(divisions.includes("grow-out")
      ? growout.map((batch) => ({
          key: `grow-out|${batch.id}`,
          name: batch.name,
          fishType: batch.fishType,
          division: "grow-out" as FishDivision,
        }))
      : []),
  ];
  const [draft, setDraft] = useState({
    batchKey: batches[0]?.key ?? "",
    fishType: batches[0]?.fishType ?? fishTypes[0] ?? "Catfish",
    quantity: 0,
    unit: "each" as FishSaleUnit,
    pricePerUnit: 0,
    cashAmount: 0,
    customerName: "",
    customerContact: "",
    dateSold: today,
    notes: "",
  });

  const selected = batches.find((batch) => batch.key === draft.batchKey);
  const total = round2(Math.max(0, draft.quantity) * Math.max(0, draft.pricePerUnit));
  const paid = Math.min(Math.max(0, draft.cashAmount), total);
  const credit = round2(Math.max(0, total - paid));
  const ordered = useMemo(
    () => [...sales].sort((a, b) => b.dateSold.localeCompare(a.dateSold)),
    [sales],
  );
  const typeBars = useMemo(() => {
    const totals = new Map<string, number>();
    for (const sale of sales) {
      const key = `${sale.fishType} · ${fishUnitLabel(sale.unit)}`;
      totals.set(key, round2((totals.get(key) ?? 0) + fishSaleTotal(sale)));
    }
    return [...totals.entries()]
      .map(([label, value]) => ({ label, value, display: formatCurrency(value) }))
      .sort((a, b) => b.value - a.value);
  }, [sales]);

  function change(patch: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.customerName.trim() || draft.quantity <= 0 || draft.pricePerUnit <= 0) return;
    onAdd({
      division: selected?.division ?? "grow-out",
      batchId: selected?.key.split("|")[1] ?? "",
      batchName: selected?.name ?? "",
      fishType: selected?.fishType ?? draft.fishType,
      quantity: draft.quantity,
      unit: draft.unit,
      pricePerUnit: draft.pricePerUnit,
      cashAmount: paid,
      customerName: draft.customerName,
      customerContact: draft.customerContact,
      dateSold: draft.dateSold,
      notes: draft.notes,
    });
    setDraft({
      batchKey: draft.batchKey,
      fishType: draft.fishType,
      quantity: 0,
      unit: draft.unit,
      pricePerUnit: draft.pricePerUnit,
      cashAmount: 0,
      customerName: "",
      customerContact: "",
      dateSold: today,
      notes: "",
    });
  }

  return (
    <>
      <article className="card">
          <div className="card-head">
            <h3>Sell fish</h3>
            <span className="card-kicker">Cash or credit</span>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-sale-batch">Batch sold from</label>
                <span className="field-hint">Optional</span>
              </div>
              <select
                id="fish-sale-batch"
                className="select-input"
                value={draft.batchKey}
                onChange={(event) => {
                  const key = event.target.value;
                  const batch = batches.find((item) => item.key === key);
                  change({ batchKey: key, fishType: batch?.fishType ?? draft.fishType });
                }}
              >
                <option value="">No batch</option>
                {batches.map((batch) => (
                  <option key={batch.key} value={batch.key}>
                    {batch.name} · {batch.fishType} ·{" "}
                    {batch.division === "hatchery" ? "Hatchery" : "Grow-out"}
                  </option>
                ))}
              </select>
            </div>
            {!selected ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-sale-type">Fish type</label>
                </div>
                <select
                  id="fish-sale-type"
                  className="select-input"
                  value={draft.fishType}
                  onChange={(event) => change({ fishType: event.target.value })}
                >
                  {fishTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-sale-qty">Quantity sold</label>
                </div>
                <NumberInput
                  id="fish-sale-qty"
                  value={draft.quantity}
                  onChange={(quantity) => change({ quantity })}
                  min={0}
                  max={9999999}
                  decimal={draft.unit === "kg"}
                  ariaLabel="Quantity sold"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-sale-unit">Unit</label>
                </div>
                <select
                  id="fish-sale-unit"
                  className="select-input"
                  value={draft.unit}
                  onChange={(event) => change({ unit: event.target.value as FishSaleUnit })}
                >
                  <option value="each">Each (per fish)</option>
                  <option value="kg">Kilograms (kg)</option>
                </select>
              </div>
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-sale-price">Price per {fishUnitLabel(draft.unit)}</label>
              </div>
              <NumberInput
                id="fish-sale-price"
                value={draft.pricePerUnit}
                onChange={(pricePerUnit) => change({ pricePerUnit })}
                min={0}
                max={999999}
                decimal
                ariaLabel={`Price per ${fishUnitLabel(draft.unit)}`}
              />
            </div>
            <p className="field-hint field-hint--block">
              Total <strong>{formatCurrency(total)}</strong> · credit{" "}
              <strong>{formatCurrency(credit)}</strong>
            </p>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-sale-paid">Cash paid now</label>
                <span className="field-hint">Leave 0 for full credit</span>
              </div>
              <NumberInput
                id="fish-sale-paid"
                value={draft.cashAmount}
                onChange={(cashAmount) => change({ cashAmount })}
                min={0}
                max={total}
                decimal
                ariaLabel="Cash paid now"
              />
            </div>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-sale-customer">Customer</label>
                </div>
                <input
                  id="fish-sale-customer"
                  type="text"
                  className="text-input"
                  value={draft.customerName}
                  maxLength={60}
                  onChange={(event) => change({ customerName: event.target.value })}
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-sale-contact">Phone</label>
                  <span className="field-hint">Optional</span>
                </div>
                <input
                  id="fish-sale-contact"
                  type="text"
                  className="text-input"
                  value={draft.customerContact}
                  maxLength={30}
                  onChange={(event) => change({ customerContact: event.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-sale-date">Date sold</label>
              </div>
              <input
                id="fish-sale-date"
                type="date"
                className="date-input"
                value={draft.dateSold}
                onChange={(event) => change({ dateSold: event.target.value })}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-sale-notes">Notes</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="fish-sale-notes"
                className="text-input text-area"
                rows={2}
                value={draft.notes}
                onChange={(event) => change({ notes: event.target.value })}
              />
            </div>
            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={
                !draft.customerName.trim() || draft.quantity <= 0 || draft.pricePerUnit <= 0
              }
            >
              Record sale
            </button>
          </form>
        </article>

      <RecordAnalytics
        title="Fish sales analytics"
        kicker={`${formatCount(ordered.length)} ${ordered.length === 1 ? "sale" : "sales"}`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Fish sales</span>
              <span className="summary-value">{formatCurrency(summary.totalSales)}</span>
              <span className="summary-sub">{formatCount(summary.count)} recorded sales</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Cash received</span>
              <span className="summary-value">{formatCurrency(summary.totalCash)}</span>
              <span className="summary-sub">Paid at the point of sale</span>
            </div>
            <div className="summary-stat summary-stat--credit">
              <span className="summary-label">Credit outstanding</span>
              <span className="summary-value">{formatCurrency(summary.totalCredit)}</span>
              <span className="summary-sub">{formatCount(outstanding.length)} unpaid sales</span>
            </div>
          </div>
        }
        empty="No fish sales recorded yet."
        bars={typeBars}
        table={
          ordered.length === 0 ? (
            <p className="log-empty">No fish sales recorded yet.</p>
          ) : (
            <ul className="poultry-log-list">
              {ordered.map((sale) => {
                const status = paymentStatus(sale);
                return (
                  <li key={sale.id} className="poultry-log-item">
                    <div className="poultry-log-head">
                      <span className="poultry-log-kind poultry-log-kind--eggs">
                        {sale.customerName || "Customer"}
                      </span>
                      <span className="poultry-log-count">
                        {sale.quantity.toLocaleString()} {fishUnitLabel(sale.unit)} ·{" "}
                        {sale.fishType}
                      </span>
                      <span className="poultry-log-date">{formatPlantedDate(sale.dateSold)}</span>
                      <span className={`pay-pill pay-pill--${status}`}>
                        {paymentStatusLabel(status)}
                      </span>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => onOpenReceipt(sale.id)}
                      >
                        Receipt
                      </button>
                      {isAdmin ? (
                        <button
                          type="button"
                          className="link-button link-button--danger"
                          onClick={() => onRemove(sale.id)}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                    <p className="poultry-capital-meta">
                      {formatCurrency(fishSaleTotal(sale))} · cash{" "}
                      {formatCurrency(sale.cashAmount)} · credit{" "}
                      {formatCurrency(sale.creditAmount)}
                      {sale.batchName ? ` · ${sale.batchName}` : ""}
                    </p>
                    {sale.notes ? <p className="poultry-log-comment">{sale.notes}</p> : null}
                  </li>
                );
              })}
            </ul>
          )
        }
      />

      <article className="card">
        <div className="card-head">
          <h3>Credit &amp; follow-up</h3>
          <span className="card-kicker">Fish sales still owing</span>
        </div>
        {outstanding.length === 0 ? (
          <p className="log-empty">Every fish sale has been paid in full.</p>
        ) : (
          <ul className="poultry-log-list">
            {outstanding.map((sale) => (
              <FishCreditRow key={sale.id} sale={sale} onReceive={onReceivePayment} />
            ))}
          </ul>
        )}
      </article>
    </>
  );
}

function FishCreditRow({
  sale,
  onReceive,
}: {
  sale: FishSale;
  onReceive: (id: string, amount: number) => void;
}) {
  const [amount, setAmount] = useState(sale.creditAmount);
  return (
    <li className="poultry-log-item">
      <div className="poultry-log-head">
        <span className="poultry-log-kind poultry-log-kind--credit">{sale.customerName}</span>
        <span className="poultry-log-count">
          {formatCurrency(sale.creditAmount)} due of {formatCurrency(fishSaleTotal(sale))}
        </span>
        <span className="poultry-log-date">{formatPlantedDate(sale.dateSold)}</span>
      </div>
      <div className="poultry-add-item">
        <NumberInput
          value={amount}
          onChange={setAmount}
          min={0}
          max={sale.creditAmount}
          decimal
          ariaLabel={`Payment amount for ${sale.customerName}`}
        />
        <button
          type="button"
          className="button-ghost button-ghost--small"
          disabled={amount <= 0}
          onClick={() => onReceive(sale.id, Math.min(amount, sale.creditAmount))}
        >
          Receive payment
        </button>
      </div>
    </li>
  );
}

/* Expenses ---------------------------------------------------------------- */

function FishExpenses({
  hatchery,
  growout,
  expenses,
  isAdmin,
  onAdd,
  onRemove,
}: {
  hatchery: FishHatcheryBatch[];
  growout: FishGrowoutBatch[];
  expenses: FishExpense[];
  isAdmin: boolean;
  onAdd: (input: FishExpenseInput) => void;
  onRemove: (id: string) => void;
}) {
  const today = todayIso();
  const [draft, setDraft] = useState({
    item: "Fish feed",
    amount: 0,
    datePurchased: today,
    division: "hatchery" as FishDivision,
    batchId: "",
    notes: "",
  });

  const ordered = useMemo(
    () =>
      [...expenses].sort(
        (a, b) =>
          b.datePurchased.localeCompare(a.datePurchased) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [expenses],
  );
  const total = totalFishExpenses(expenses);
  const itemBars = useMemo(() => {
    const totals = new Map<string, number>();
    for (const expense of expenses) {
      totals.set(expense.item, round2((totals.get(expense.item) ?? 0) + expense.amount));
    }
    return [...totals.entries()]
      .map(([label, value]) => ({ label, value, display: formatCurrency(value) }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);
  const batchOptions =
    draft.division === "hatchery"
      ? hatchery.map((batch) => ({ id: batch.id, name: batch.name }))
      : growout.map((batch) => ({ id: batch.id, name: batch.name }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.amount <= 0 || !draft.item.trim()) return;
    onAdd(draft);
    setDraft({
      item: draft.item,
      amount: 0,
      datePurchased: today,
      division: draft.division,
      batchId: "",
      notes: "",
    });
  }

  return (
    <>
      <article className="card">
          <div className="card-head">
            <h3>Record a fish cost</h3>
            <span className="card-kicker">Expense</span>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-expense-item">What was bought</label>
              </div>
              <input
                id="fish-expense-item"
                type="text"
                className="text-input"
                list="fish-expense-items"
                value={draft.item}
                maxLength={50}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, item: event.target.value }))
                }
              />
              <datalist id="fish-expense-items">
                {DEFAULT_FISH_EXPENSE_ITEMS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-expense-amount">Amount</label>
                </div>
                <NumberInput
                  id="fish-expense-amount"
                  value={draft.amount}
                  onChange={(amount) => setDraft((current) => ({ ...current, amount }))}
                  min={0}
                  max={9999999}
                  decimal
                  ariaLabel="Expense amount"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-expense-date">Date</label>
                </div>
                <input
                  id="fish-expense-date"
                  type="date"
                  className="date-input"
                  value={draft.datePurchased}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, datePurchased: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-expense-division">Arm of the farm</label>
                </div>
                <select
                  id="fish-expense-division"
                  className="select-input"
                  value={draft.division}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      division: event.target.value as FishDivision,
                      batchId: "",
                    }))
                  }
                >
                  {FISH_DIVISIONS.map((division) => (
                    <option key={division.id} value={division.id}>
                      {division.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="fish-expense-batch">Batch</label>
                  <span className="field-hint">Optional</span>
                </div>
                <select
                  id="fish-expense-batch"
                  className="select-input"
                  value={draft.batchId}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, batchId: event.target.value }))
                  }
                >
                  <option value="">No batch</option>
                  {batchOptions.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="fish-expense-notes">Notes</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="fish-expense-notes"
                className="text-input text-area"
                rows={2}
                value={draft.notes}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, notes: event.target.value }))
                }
              />
            </div>
            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={draft.amount <= 0 || !draft.item.trim()}
            >
              Save expense
            </button>
          </form>
        </article>

      <RecordAnalytics
        title="Fish expense analytics"
        kicker={`${formatCount(ordered.length)} ${ordered.length === 1 ? "cost" : "costs"}`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Fish expenses</span>
              <span className="summary-value">{formatCurrency(total)}</span>
              <span className="summary-sub">{formatCount(expenses.length)} recorded costs</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Hatchery spend</span>
              <span className="summary-value">
                {formatCurrency(
                  totalFishExpenses(expenses.filter((expense) => expense.division === "hatchery")),
                )}
              </span>
              <span className="summary-sub">Brood stock and hatching</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Grow-out spend</span>
              <span className="summary-value">
                {formatCurrency(
                  totalFishExpenses(expenses.filter((expense) => expense.division === "grow-out")),
                )}
              </span>
              <span className="summary-sub">Ponds, feed and labour</span>
            </div>
          </div>
        }
        empty="No fish expenses recorded yet."
        bars={itemBars}
        table={
          ordered.length === 0 ? (
            <p className="log-empty">No fish expenses recorded yet.</p>
          ) : (
            <ul className="poultry-log-list">
              {ordered.map((expense) => {
                const batch =
                  expense.division === "hatchery"
                    ? hatchery.find((item) => item.id === expense.batchId)
                    : growout.find((item) => item.id === expense.batchId);
                return (
                  <li key={expense.id} className="poultry-log-item">
                    <div className="poultry-log-head">
                      <span className="poultry-log-kind poultry-log-kind--feed">
                        {expense.item}
                      </span>
                      <span className="poultry-log-count">
                        {formatCurrency(expense.amount)}
                      </span>
                      <span className="poultry-log-date">
                        {formatPlantedDate(expense.datePurchased)}
                      </span>
                      {isAdmin ? (
                        <button
                          type="button"
                          className="link-button link-button--danger"
                          onClick={() => onRemove(expense.id)}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                    <p className="poultry-capital-meta">
                      {expense.division === "hatchery" ? "Hatchery" : "Grow-out"}
                      {batch ? ` · ${batch.name}` : ""}
                    </p>
                    {expense.notes ? <p className="poultry-log-comment">{expense.notes}</p> : null}
                  </li>
                );
              })}
            </ul>
          )
        }
      />
    </>
  );
}
