import { useMemo, useState, type FormEvent } from "react";
import NumberInput from "./NumberInput";
import RecordAnalytics from "./RecordAnalytics";
import CreditPanel from "./CreditPanel";
import PoultryAccessPanel from "./PoultryAccessPanel";
import ProLockCard from "./ProLockCard";
import type { AccountSummary, FarmAccess } from "../auth";
import {
  DEFAULT_EGGS_PER_CRATE,
  POULTRY_LOAN_REPAYMENT_ITEM,
  formatCount,
  formatCurrency,
  formatPlantedDate,
  poultryCapitalKindLabel,
  poultryCapitalOutstanding,
  poultryCapitalRepaid,
  poultryCapitalSummary,
  poultryBatchFlock,
  poultryBatchTaskCheckKey,
  poultryBirdsAlive,
  poultryBirdSaleTotal,
  poultryBirdSalesSummary,
  poultryDayPlan,
  poultryEggs,
  poultryLogLabel,
  poultrySaleTotal,
  poultrySalesSummary,
  poultryTaskCheckKey,
  poultryUpcomingPlan,
  round2,
  todayIso,
  totalPoultryExpenses,
  type Branch,
  type PoultryBatch,
  type PoultryBirdSale,
  type PoultryBirdSaleInput,
  type PoultryCapital,
  type PoultryCapitalInput,
  type PoultryCapitalKind,
  type PoultryExpense,
  type PoultryExpenseInput,
  type PoultryFlock,
  type PoultryLogEntry,
  type PoultryLogInput,
  type PoultryLocation,
  type PoultryLogKind,
  type PoultrySale,
  type PoultrySaleInput,
  type Sale,
} from "../types";

export type PoultryTab =
  | "daily"
  | "sales"
  | "credit"
  | "log"
  | "expenses"
  | "capital"
  | "analysis"
  | "team";

export const POULTRY_TABS: { id: PoultryTab; label: string; icon: string; adminOnly?: boolean }[] = [
  { id: "daily", label: "Daily tasks", icon: "🔔" },
  { id: "sales", label: "Sales", icon: "₵" },
  { id: "credit", label: "Credit & follow-up", icon: "🧾" },
  { id: "log", label: "Mortality & damaged eggs", icon: "🐔" },
  { id: "expenses", label: "Expenses", icon: "🧮" },
  { id: "capital", label: "Investments & loans", icon: "🏦" },
  { id: "analysis", label: "Analysis", icon: "📈" },
  { id: "team", label: "Team & access", icon: "👥", adminOnly: true },
];

const EGG_CROPS = [{ id: "eggs", name: "Crates of eggs", emoji: "🥚" }];

type Props = {
  sales: PoultrySale[];
  logs: PoultryLogEntry[];
  expenses: PoultryExpense[];
  capital: PoultryCapital[];
  flock: PoultryFlock;
  birdSales: PoultryBirdSale[];
  batches: PoultryBatch[];
  taskChecks: string[];
  expenseItems: string[];
  location: PoultryLocation;
  tab: PoultryTab;
  onTabChange: (tab: PoultryTab) => void;
  /** Sections this account's poultry switches allow. */
  allowedTabs: PoultryTab[];
  /** The built-in daily schedule is a Pro feature. */
  dailyUnlocked: boolean;
  onUnlockPro: () => void;
  accounts: AccountSummary[];
  accountsError: string | null;
  isAdmin: boolean;
  onOpenReceipt: (saleId: string) => void;
  onCreateAccount: (input: {
    name: string;
    username: string;
    password: string;
    farm: FarmAccess;
  }) => Promise<string | null>;
  onResetAccount: (username: string, password: string) => Promise<string | null>;
  onRemoveAccount: (username: string) => Promise<string | null>;
  onRefreshAccounts: () => void;
  onAddSale: (input: PoultrySaleInput) => void;
  onRemoveSale: (id: string) => void;
  onAddLog: (input: PoultryLogInput) => void;
  onRemoveLog: (id: string) => void;
  onAddExpense: (input: PoultryExpenseInput) => void;
  onRemoveExpense: (id: string) => void;
  onAddCapital: (input: PoultryCapitalInput) => void;
  onRemoveCapital: (id: string) => void;
  onAddExpenseItem: (name: string) => void;
  onAddBirdSale: (input: PoultryBirdSaleInput) => void;
  onRemoveBirdSale: (id: string) => void;
  onSaveFlock: (flock: PoultryFlock) => void;
  onAddBatch: (name: string, input?: Partial<PoultryFlock>) => void;
  onSaveBatch: (batch: PoultryBatch) => void;
  onToggleTask: (checkKey: string) => void;
};

/** Poultry sales, credit follow-up, flock losses and poultry expenses. */
export default function PoultryPanel({
  sales,
  logs,
  expenses,
  capital,
  flock,
  birdSales,
  batches,
  taskChecks,
  expenseItems,
  location,
  tab,
  onTabChange,
  allowedTabs,
  dailyUnlocked,
  onUnlockPro,
  accounts,
  accountsError,
  isAdmin,
  onOpenReceipt,
  onCreateAccount,
  onResetAccount,
  onRemoveAccount,
  onRefreshAccounts,
  onAddSale,
  onRemoveSale,
  onAddLog,
  onRemoveLog,
  onAddExpense,
  onRemoveExpense,
  onAddCapital,
  onRemoveCapital,
  onAddExpenseItem,
  onAddBirdSale,
  onRemoveBirdSale,
  onSaveFlock,
  onAddBatch,
  onSaveBatch,
  onToggleTask,
}: Props) {
  // Poultry is its own business, so it is never tagged to a hydroponic branch.
  const scopeLabel = location.name;
  const setTab = onTabChange;
  const visibleTabs = POULTRY_TABS.filter((item) => allowedTabs.includes(item.id));
  // A section the account may not open never renders, even if it was selected before.
  const activeTab: PoultryTab = allowedTabs.includes(tab) ? tab : visibleTabs[0]?.id ?? "daily";
  const today = todayIso();
  const pendingTasks = useMemo(() => {
    if (!dailyUnlocked) return 0;
    if (batches.length === 0) {
      const alive = poultryBirdsAlive(flock, logs, birdSales);
      const plan = poultryDayPlan(flock, alive, today);
      return plan
        ? plan.tasks.filter(
            (task) => !taskChecks.includes(poultryTaskCheckKey(plan.date, task.key)),
          ).length
        : 0;
    }
    return batches.reduce((total, batch) => {
      const batchFlock = poultryBatchFlock(batch);
      const alive = poultryBirdsAlive(
        batchFlock,
        logs.filter((entry) => entry.batch === batch.name),
        birdSales.filter((sale) => sale.batch === batch.name),
      );
      const plan = poultryDayPlan(batchFlock, alive, today);
      if (!plan) return total;
      return (
        total +
        plan.tasks.filter(
          (task) => !taskChecks.includes(poultryBatchTaskCheckKey(batch.id, plan.date, task.key)),
        ).length
      );
    }, 0);
  }, [batches, flock, logs, birdSales, taskChecks, today, dailyUnlocked]);

  return (
    <section className="poultry-module" aria-label="Poultry">
      <div className="panel-head poultry-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🐔
          </span>
          <div>
            <h2 className="panel-title">Poultry</h2>
            <p className="panel-sub">
              Egg sales, customer credit, bird mortality and poultry costs — captured offline and
              shared when you sync.
            </p>
          </div>
        </div>
        <span className="chip">{scopeLabel}</span>
        {pendingTasks > 0 ? (
          <button
            type="button"
            className="chip chip--alert"
            onClick={() => setTab("daily")}
          >
            🔔 {pendingTasks} {pendingTasks === 1 ? "task" : "tasks"} today
          </button>
        ) : null}
      </div>

      <div className="poultry-tabs" role="tablist" aria-label="Poultry sections">
        {visibleTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activeTab === item.id}
            className="poultry-tab"
            onClick={() => setTab(item.id)}
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {activeTab === "daily" ? (
        dailyUnlocked ? (
          <PoultryDaily
            flock={flock}
            logs={logs}
            birdSales={birdSales}
            batches={batches}
            taskChecks={taskChecks}
            onSaveFlock={onSaveFlock}
            onAddBatch={onAddBatch}
            onSaveBatch={onSaveBatch}
            onToggleTask={onToggleTask}
          />
        ) : (
          <ProLockCard
            icon="🐔"
            title="Poultry Daily Schedule"
            description="The full daily feeding, egg collection, health and hygiene schedule is part of Pro. Import it to your own editable schedule once unlocked."
            benefits={[
              "Daily feed, water and egg collection reminders",
              "Health, mortality and house-cleaning checks",
              "Import it and edit every day, time and message",
            ]}
            onUnlock={onUnlockPro}
          />
        )
      ) : null}

      {activeTab === "sales" ? (
        <PoultrySales
          sales={sales}
          birdSales={birdSales}
          batches={batches}
          isAdmin={isAdmin}
          onAddSale={onAddSale}
          onRemoveSale={onRemoveSale}
          onAddBirdSale={onAddBirdSale}
          onRemoveBirdSale={onRemoveBirdSale}
          onAddBatch={onAddBatch}
          onOpenReceipt={onOpenReceipt}
        />
      ) : null}

      {activeTab === "credit" ? (
        <PoultryCredit
          sales={sales}
          branches={[]}
          scopeLabel={scopeLabel}
          onOpenReceipt={onOpenReceipt}
        />
      ) : null}

      {activeTab === "log" ? (
        <PoultryLogs
          logs={logs}
          batches={batches.map((batch) => batch.name)}
          isAdmin={isAdmin}
          onAddLog={onAddLog}
          onRemoveLog={onRemoveLog}
        />
      ) : null}

      {activeTab === "expenses" ? (
        <PoultryExpenses
          expenses={expenses}
          capital={capital}
          expenseItems={expenseItems}
          batches={batches.map((batch) => batch.name)}
          isAdmin={isAdmin}
          onAddExpense={onAddExpense}
          onRemoveExpense={onRemoveExpense}
          onAddExpenseItem={onAddExpenseItem}
        />
      ) : null}

      {activeTab === "capital" ? (
        <PoultryCapitalPanel
          capital={capital}
          expenses={expenses}
          isAdmin={isAdmin}
          onAddCapital={onAddCapital}
          onRemoveCapital={onRemoveCapital}
        />
      ) : null}

      {activeTab === "analysis" ? (
        <PoultryAnalysis
          sales={sales}
          birdSales={birdSales}
          logs={logs}
          expenses={expenses}
          capital={capital}
          batches={batches}
          flock={flock}
        />
      ) : null}

      {activeTab === "team" && isAdmin ? (
        <PoultryAccessPanel
          accounts={accounts}
          error={accountsError}
          onCreate={onCreateAccount}
          onReset={onResetAccount}
          onRemove={onRemoveAccount}
          onRefresh={onRefreshAccounts}
        />
      ) : null}
    </section>
  );
}

/* Sales -------------------------------------------------------------------- */

type SaleDraft = {
  customerName: string;
  customerContact: string;
  crates: number;
  eggsPerCrate: number;
  pricePerCrate: number;
  mode: "cash" | "credit";
  paid: number;
  batch: string;
  dateSold: string;
  notes: string;
};

function emptySaleDraft(): SaleDraft {
  return {
    customerName: "",
    customerContact: "",
    crates: 0,
    eggsPerCrate: DEFAULT_EGGS_PER_CRATE,
    pricePerCrate: 0,
    mode: "cash",
    paid: 0,
    batch: "",
    dateSold: todayIso(),
    notes: "",
  };
}

type BirdDraft = {
  birds: number;
  pricePerBird: number;
  customerName: string;
  customerContact: string;
  batch: string;
  dateSold: string;
  notes: string;
};

function emptyBirdDraft(): BirdDraft {
  return {
    birds: 0,
    pricePerBird: 0,
    customerName: "",
    customerContact: "",
    batch: "",
    dateSold: todayIso(),
    notes: "",
  };
}

function PoultrySales({
  sales,
  birdSales,
  batches,
  isAdmin,
  onAddSale,
  onRemoveSale,
  onAddBirdSale,
  onRemoveBirdSale,
  onAddBatch,
  onOpenReceipt,
}: {
  sales: PoultrySale[];
  birdSales: PoultryBirdSale[];
  batches: PoultryBatch[];
  isAdmin: boolean;
  onAddSale: (input: PoultrySaleInput) => void;
  onRemoveSale: (id: string) => void;
  onAddBirdSale: (input: PoultryBirdSaleInput) => void;
  onRemoveBirdSale: (id: string) => void;
  onAddBatch: (name: string, input?: Partial<PoultryFlock>) => void;
  onOpenReceipt: (saleId: string) => void;
}) {
  const [draft, setDraft] = useState<SaleDraft>(emptySaleDraft);
  const [birdDraft, setBirdDraft] = useState<BirdDraft>(emptyBirdDraft);
  const [newBatch, setNewBatch] = useState("");
  const summary = useMemo(() => poultrySalesSummary(sales), [sales]);
  const birdSummary = useMemo(() => poultryBirdSalesSummary(birdSales), [birdSales]);
  const orderedBirds = useMemo(
    () =>
      [...birdSales].sort(
        (a, b) => b.dateSold.localeCompare(a.dateSold) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [birdSales],
  );

  function changeBird(patch: Partial<BirdDraft>) {
    setBirdDraft((current) => ({ ...current, ...patch }));
  }

  function addBatch() {
    const trimmed = newBatch.trim();
    if (!trimmed) return;
    onAddBatch(trimmed);
    changeBird({ batch: trimmed });
    setNewBatch("");
  }

  function submitBird(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (birdDraft.birds <= 0 || birdDraft.pricePerBird <= 0) return;
    onAddBirdSale({
      birds: birdDraft.birds,
      pricePerBird: birdDraft.pricePerBird,
      customerName: birdDraft.customerName.trim(),
      customerContact: birdDraft.customerContact.trim(),
      batch: birdDraft.batch,
      dateSold: birdDraft.dateSold,
      notes: birdDraft.notes,
      branchId: "",
    });
    setBirdDraft(emptyBirdDraft());
  }
  const ordered = useMemo(
    () =>
      [...sales].sort(
        (a, b) => b.dateSold.localeCompare(a.dateSold) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [sales],
  );

  const total = poultrySaleTotal(draft);
  const eggs = poultryEggs(draft);
  const paid = draft.mode === "cash" ? total : Math.min(draft.paid, total);
  const credit = Math.max(0, total - paid);
  const canSave = draft.crates > 0 && draft.pricePerCrate > 0;

  function change(patch: Partial<SaleDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    onAddSale({
      customerName: draft.customerName.trim(),
      customerContact: draft.customerContact.trim(),
      crates: draft.crates,
      eggsPerCrate: draft.eggsPerCrate,
      pricePerCrate: draft.pricePerCrate,
      cashAmount: paid,
      branchId: "",
      batch: draft.batch.trim() || undefined,
      dateSold: draft.dateSold,
      notes: draft.notes,
    });
    setDraft(emptySaleDraft());
  }

  return (
    <div className="poultry-body">
      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Log an egg sale</h3>
            <span className="card-kicker">New record</span>
          </div>

          <form className="stack-form" onSubmit={submit}>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-crates">Crates sold</label>
                </div>
                <NumberInput
                  id="poultry-crates"
                  value={draft.crates}
                  onChange={(crates) => change({ crates })}
                  min={0}
                  max={999999}
                  ariaLabel="Crates sold"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-eggs-per-crate">Eggs per crate</label>
                  <span className="field-hint">Default 30</span>
                </div>
                <NumberInput
                  id="poultry-eggs-per-crate"
                  value={draft.eggsPerCrate}
                  onChange={(eggsPerCrate) => change({ eggsPerCrate })}
                  min={1}
                  max={999}
                  ariaLabel="Eggs per crate"
                />
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-price">Price per crate</label>
                <span className="field-hint">GH₵</span>
              </div>
              <NumberInput
                id="poultry-price"
                decimal
                value={draft.pricePerCrate}
                onChange={(pricePerCrate) => change({ pricePerCrate })}
                min={0}
                max={999999}
                                  ariaLabel="Price per crate in cedis"
                />
              </div>

            {batches.length > 0 ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-sale-batch">Batch</label>
                  <span className="field-hint">Optional</span>
                </div>
                <select
                  id="poultry-sale-batch"
                  className="select-input"
                  value={draft.batch}
                  onChange={(event) => change({ batch: event.target.value })}
                >
                  <option value="">No batch</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.name}>
                      {batch.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="sale-breakdown">
              <div className="sale-breakdown-row">
                <span>
                  {formatCount(draft.crates)} crates × {formatCurrency(draft.pricePerCrate)}
                </span>
                <span>{formatCurrency(total)}</span>
              </div>
              <div className="sale-breakdown-row">
                <span>{formatCount(eggs)} eggs in total</span>
                <span>{formatCurrency(credit)} due</span>
              </div>
              <div className="sale-total-preview">
                <span>Sale total</span>
                <span className="sale-total-preview-value">{formatCurrency(total)}</span>
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <span>Payment</span>
              </div>
              <div className="payment-choice">
                <label className={draft.mode === "cash" ? "payment-option is-active" : "payment-option"}>
                  <input
                    type="radio"
                    name="poultry-payment"
                    checked={draft.mode === "cash"}
                    onChange={() => change({ mode: "cash" })}
                  />
                  Cash — paid in full
                </label>
                <label className={draft.mode === "credit" ? "payment-option is-active" : "payment-option"}>
                  <input
                    type="radio"
                    name="poultry-payment"
                    checked={draft.mode === "credit"}
                    onChange={() => change({ mode: "credit" })}
                  />
                  Credit
                </label>
              </div>
            </div>

            {draft.mode === "credit" ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-paid">Amount paid now</label>
                  <span className="field-hint">Balance becomes credit</span>
                </div>
                <NumberInput
                  id="poultry-paid"
                  decimal
                  value={draft.paid}
                  onChange={(value) => change({ paid: value })}
                  min={0}
                  max={9999999}
                  ariaLabel="Amount paid now in cedis"
                />
              </div>
            ) : null}

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-customer">Customer name / business</label>
              </div>
              <input
                id="poultry-customer"
                type="text"
                className="text-input"
                value={draft.customerName}
                placeholder="e.g. Makola Egg Traders"
                onChange={(event) => change({ customerName: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-contact">Contact number / info</label>
              </div>
              <input
                id="poultry-contact"
                type="text"
                className="text-input"
                value={draft.customerContact}
                placeholder="e.g. 024 555 0198"
                onChange={(event) => change({ customerContact: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-sale-date">Date sold</label>
              </div>
              <input
                id="poultry-sale-date"
                type="date"
                className="date-input"
                value={draft.dateSold}
                onChange={(event) => change({ dateSold: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-sale-notes">Comment</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="poultry-sale-notes"
                className="text-input text-area"
                rows={2}
                value={draft.notes}
                placeholder="Delivery details, balance agreement…"
                onChange={(event) => change({ notes: event.target.value })}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!canSave}
            >
              Save egg sale
            </button>
            {credit > 0 ? (
              <p className="field-hint">
                {formatCurrency(credit)} will be recorded as credit for this customer.
              </p>
            ) : (
              <p className="field-hint">A receipt number is assigned automatically when you save.</p>
            )}
          </form>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>How poultry sales work</h3>
            <span className="card-kicker">Guide</span>
          </div>
          <ul className="poultry-guide">
            <li>
              One crate is <strong>{DEFAULT_EGGS_PER_CRATE} eggs</strong> by default; change the
              eggs-per-crate figure when a customer buys a different size.
            </li>
            <li>
              Choose <strong>Cash</strong> for a sale paid in full, or <strong>Credit</strong> to
              record part payment and keep the balance for follow-up.
            </li>
            <li>
              The <strong>Credit &amp; follow-up</strong> tab lists every customer still owing,
              with call and WhatsApp links and their unpaid receipts.
            </li>
            <li>
              Bird mortality and damaged eggs are logged on their own tab, with a comment box for
              the cause.
            </li>
          </ul>
        </article>
      </div>

      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Sell birds</h3>
            <span className="card-kicker">
              {formatCount(birdSummary.birds)} birds · {formatCurrency(birdSummary.total)}
            </span>
          </div>

          <form className="stack-form" onSubmit={submitBird}>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-birds-sold">Birds sold</label>
                </div>
                <NumberInput
                  id="poultry-birds-sold"
                  value={birdDraft.birds}
                  onChange={(birds) => changeBird({ birds })}
                  min={0}
                  max={999999}
                  ariaLabel="Birds sold"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-price-per-bird">Price per bird</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="poultry-price-per-bird"
                  decimal
                  value={birdDraft.pricePerBird}
                  onChange={(pricePerBird) => changeBird({ pricePerBird })}
                  min={0}
                  max={999999}
                  ariaLabel="Price per bird in cedis"
                />
              </div>
            </div>

            <div className="sale-breakdown">
              <div className="sale-breakdown-row">
                <span>
                  {formatCount(birdDraft.birds)} birds × {formatCurrency(birdDraft.pricePerBird)}
                </span>
                <span>
                  {formatCurrency(
                    round2(Math.max(0, birdDraft.birds) * Math.max(0, birdDraft.pricePerBird)),
                  )}
                </span>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-bird-batch">Batch</label>
                  <span className="field-hint">Optional</span>
                </div>
                <select
                  id="poultry-bird-batch"
                  className="select-input"
                  value={birdDraft.batch}
                  onChange={(event) => changeBird({ batch: event.target.value })}
                >
                  <option value="">No batch</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.name}>
                      {batch.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-new-batch">New batch</label>
                  <span className="field-hint">Used by sales and expenses</span>
                </div>
                <div className="poultry-add-item">
                  <input
                    id="poultry-new-batch"
                    type="text"
                    className="text-input"
                    value={newBatch}
                    maxLength={40}
                    placeholder="e.g. Batch 1"
                    onChange={(event) => setNewBatch(event.target.value)}
                  />
                  <button
                    type="button"
                    className="button-ghost button-ghost--small"
                    onClick={addBatch}
                    disabled={!newBatch.trim()}
                  >
                    Add batch
                  </button>
                </div>
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-bird-customer">Customer name / business</label>
              </div>
              <input
                id="poultry-bird-customer"
                type="text"
                className="text-input"
                value={birdDraft.customerName}
                placeholder="e.g. Kaneshie poultry buyer"
                onChange={(event) => changeBird({ customerName: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-bird-contact">Contact number / info</label>
              </div>
              <input
                id="poultry-bird-contact"
                type="text"
                className="text-input"
                value={birdDraft.customerContact}
                placeholder="e.g. 024 555 0198"
                onChange={(event) => changeBird({ customerContact: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-bird-date">Date sold</label>
              </div>
              <input
                id="poultry-bird-date"
                type="date"
                className="date-input"
                value={birdDraft.dateSold}
                onChange={(event) => changeBird({ dateSold: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-bird-notes">Comment</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="poultry-bird-notes"
                className="text-input text-area"
                rows={2}
                value={birdDraft.notes}
                placeholder="Spent layers, culls, transport…"
                onChange={(event) => changeBird({ notes: event.target.value })}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={birdDraft.birds <= 0 || birdDraft.pricePerBird <= 0}
            >
              Save bird sale
            </button>
            <p className="field-hint">
              Birds sold come off the flock, so the daily feed target drops with them.
            </p>
          </form>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Birds sold ledger</h3>
            <span className="card-kicker">
              {formatCount(orderedBirds.length)} {orderedBirds.length === 1 ? "record" : "records"}
            </span>
          </div>
          {orderedBirds.length === 0 ? (
            <p className="log-empty">No birds sold yet.</p>
          ) : (
            <ul className="poultry-log-list">
              {orderedBirds.map((sale) => (
                <li key={sale.id} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">
                      {formatCount(sale.birds)} birds
                    </span>
                    <span className="poultry-log-count">
                      {formatCurrency(poultryBirdSaleTotal(sale))}
                    </span>
                    <span className="poultry-log-date">
                      {formatPlantedDate(sale.dateSold)}
                    </span>
                    {isAdmin ? (
                      <button
                        type="button"
                        className="link-button link-button--danger"
                        onClick={() => onRemoveBirdSale(sale.id)}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                  <p className="poultry-capital-name">
                    {sale.customerName || "Walk-in buyer"}
                    {sale.batch ? ` · ${sale.batch}` : ""}
                  </p>
                  <p className="poultry-capital-meta">
                    {formatCurrency(sale.pricePerBird)} per bird · #REC-{sale.receiptNumber}
                  </p>
                  {sale.notes ? <p className="poultry-log-comment">{sale.notes}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      <RecordAnalytics
        title="Poultry sales analytics"
        kicker={`${formatCount(ordered.length)} ${ordered.length === 1 ? "record" : "records"}`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Crates sold</span>
              <span className="summary-value">{formatCount(summary.crates)}</span>
              <span className="summary-sub">{formatCount(summary.eggs)} eggs</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Sales value</span>
              <span className="summary-value">{formatCurrency(summary.totalSales)}</span>
              <span className="summary-sub">
                {formatCount(summary.count)} {summary.count === 1 ? "receipt" : "receipts"}
              </span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Cash collected</span>
              <span className="summary-value">{formatCurrency(summary.totalCash)}</span>
              <span className="summary-sub">Paid at the point of sale</span>
            </div>
            <div className="summary-stat summary-stat--credit">
              <span className="summary-label">Credit outstanding</span>
              <span className="summary-value">{formatCurrency(summary.totalCredit)}</span>
              <span className="summary-sub">Follow up on the Credit tab</span>
            </div>
          </div>
        }
        empty="No poultry sales yet. Save an egg sale to build the ledger."
        bars={ordered.map((sale) => ({
          label: `${sale.batch || "No batch"} · ${sale.customerName || "Walk-in customer"}`,
          value: poultrySaleTotal(sale),
          display: formatCurrency(poultrySaleTotal(sale)),
        }))}
        table={
        <div className="sales-table-wrap">
          <table className="sales-table">
            <thead>
              <tr>
                <th scope="col">Date sold</th>
                <th scope="col">Customer</th>
                <th scope="col" className="num">
                  Crates
                </th>
                <th scope="col" className="num">
                  Eggs
                </th>
                <th scope="col" className="num">
                  Price / crate
                </th>
                <th scope="col" className="num">
                  Total
                </th>
                <th scope="col" className="num">
                  Paid
                </th>
                <th scope="col" className="num">
                  Due
                </th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {ordered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="sales-empty">
                    No poultry sales yet. Save an egg sale to build the ledger.
                  </td>
                </tr>
              ) : (
                ordered.map((sale) => (
                  <tr key={sale.id}>
                    <td className="sale-date">{formatPlantedDate(sale.dateSold)}</td>
                    <td>
                      <span className="sale-customer">
                        {sale.customerName || "Walk-in customer"}
                        {sale.customerContact ? ` : ${sale.customerContact}` : ""}
                      </span>
                      <span className="sale-receipt-no">
                        #REC-{sale.receiptNumber}
                        {sale.batch ? ` · ${sale.batch}` : ""}
                      </span>
                      {sale.notes ? <span className="sale-note">{sale.notes}</span> : null}
                    </td>
                    <td className="num">{formatCount(sale.crates)}</td>
                    <td className="num">{formatCount(poultryEggs(sale))}</td>
                    <td className="num">{formatCurrency(sale.pricePerCrate)}</td>
                    <td className="num sale-total">{formatCurrency(poultrySaleTotal(sale))}</td>
                    <td className="num">{formatCurrency(sale.cashAmount)}</td>
                    <td className="num">
                      {sale.creditAmount > 0 ? (
                        <span className="pay-pill pay-pill--credit">
                          {formatCurrency(sale.creditAmount)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <div className="table-actions">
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
                            onClick={() => onRemoveSale(sale.id)}
                            aria-label={`Delete poultry sale #REC-${sale.receiptNumber}`}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        }
      />
    </div>
  );
}

/* Credit ------------------------------------------------------------------- */

function PoultryCredit({
  sales,
  branches,
  scopeLabel,
  onOpenReceipt,
}: {
  sales: PoultrySale[];
  branches: Branch[];
  scopeLabel: string;
  onOpenReceipt: (saleId: string) => void;
}) {
  // The credit desk is shared with hydroponics, so adapt poultry sales to it.
  const creditSales: Sale[] = useMemo(
    () =>
      sales.map((sale) => ({
        id: sale.id,
        cropId: "eggs",
        quantity: sale.crates,
        unitPrice: sale.pricePerCrate,
        discount: 0,
        vatRate: 0,
        cashAmount: sale.cashAmount,
        creditAmount: sale.creditAmount,
        branchId: sale.branchId,
        dateSold: sale.dateSold,
        customerName: sale.customerName,
        customerContact: sale.customerContact,
        receiptNumber: sale.receiptNumber,
        loggedAt: sale.loggedAt,
      })),
    [sales],
  );

  return (
    <div className="poultry-body">
      <CreditPanel
        sales={creditSales}
        crops={EGG_CROPS}
        branches={branches}
        scopeLabel={`Poultry · ${scopeLabel}`}
        unitLabel="Crates"
        itemLabel="Item"
        onOpenReceipt={onOpenReceipt}
      />
    </div>
  );
}

/* Mortality & damaged eggs ------------------------------------------------- */

function PoultryLogs({
  logs,
  batches,
  isAdmin,
  onAddLog,
  onRemoveLog,
}: {
  logs: PoultryLogEntry[];
  batches: string[];
  isAdmin: boolean;
  onAddLog: (input: PoultryLogInput) => void;
  onRemoveLog: (id: string) => void;
}) {
  const [kind, setKind] = useState<PoultryLogKind>("mortality");
  const [count, setCount] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [comment, setComment] = useState("");
  const [batch, setBatch] = useState("");

  const ordered = useMemo(
    () => [...logs].sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt)),
    [logs],
  );
  const birdsLost = logs
    .filter((entry) => entry.kind === "mortality")
    .reduce((total, entry) => total + entry.count, 0);
  const eggsDamaged = logs
    .filter((entry) => entry.kind === "damaged-eggs")
    .reduce((total, entry) => total + entry.count, 0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (count <= 0) return;
    onAddLog({
      kind,
      count,
      date,
      comment,
      branchId: "",
      batch: batch || undefined,
    });
    setCount(0);
    setComment("");
    setDate(todayIso());
  }

  return (
    <div className="poultry-body">
        <article className="card">
          <div className="card-head">
            <h3>Log a loss</h3>
            <span className="card-kicker">New record</span>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-log-kind">What happened</label>
              </div>
              <select
                id="poultry-log-kind"
                className="select-input"
                value={kind}
                onChange={(event) => setKind(event.target.value as PoultryLogKind)}
              >
                <option value="mortality">Bird mortality</option>
                <option value="damaged-eggs">Damaged eggs</option>
              </select>
            </div>

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-log-count">
                    {kind === "mortality" ? "Birds lost" : "Eggs damaged"}
                  </label>
                </div>
                <NumberInput
                  id="poultry-log-count"
                  value={count}
                  onChange={setCount}
                  min={0}
                  max={999999}
                  ariaLabel={kind === "mortality" ? "Birds lost" : "Eggs damaged"}
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-log-date">Date</label>
                </div>
                <input
                  id="poultry-log-date"
                  type="date"
                  className="date-input"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
            </div>

            {batches.length > 0 ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-log-batch">Batch</label>
                  <span className="field-hint">Keeps each batch&apos;s bird count right</span>
                </div>
                <select
                  id="poultry-log-batch"
                  className="select-input"
                  value={batch}
                  onChange={(event) => setBatch(event.target.value)}
                >
                  <option value="">Whole farm</option>
                  {batches.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-log-comment">Further comment</label>
                <span className="field-hint">Cause, treatment or observation</span>
              </div>
              <textarea
                id="poultry-log-comment"
                className="text-input text-area"
                rows={3}
                value={comment}
                placeholder="e.g. Heat stress in house 2; vet notified."
                onChange={(event) => setComment(event.target.value)}
              />
            </div>

            <button type="submit" className="button-primary button-primary--block" disabled={count <= 0}>
              Save entry
            </button>
          </form>
        </article>

      <RecordAnalytics
        title="Loss analytics"
        kicker={`${formatCount(ordered.length)} entries`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Birds lost</span>
              <span className="summary-value">{formatCount(birdsLost)}</span>
              <span className="summary-sub">All recorded mortalities</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Eggs damaged</span>
              <span className="summary-value">{formatCount(eggsDamaged)}</span>
              <span className="summary-sub">Broken, cracked or spoiled</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Entries</span>
              <span className="summary-value">{formatCount(logs.length)}</span>
              <span className="summary-sub">Each keeps its own comment</span>
            </div>
          </div>
        }
        empty="No mortality or damaged-egg entries yet."
        bars={ordered.map((entry) => ({
          label: `${poultryLogLabel(entry.kind)} · ${formatPlantedDate(entry.date)}`,
          value: entry.count,
          display: `${formatCount(entry.count)} ${entry.kind === "mortality" ? "birds" : "eggs"}`,
        }))}
        table={
          ordered.length === 0 ? (
            <p className="log-empty">No mortality or damaged-egg entries yet.</p>
          ) : (
            <ul className="poultry-log-list">
              {ordered.map((entry) => (
                <li key={entry.id} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span
                      className={`poultry-log-kind poultry-log-kind--${
                        entry.kind === "mortality" ? "mortality" : "eggs"
                      }`}
                    >
                      {poultryLogLabel(entry.kind)}
                    </span>
                    <span className="poultry-log-count">
                      {formatCount(entry.count)} {entry.kind === "mortality" ? "birds" : "eggs"}
                      {entry.batch ? ` · ${entry.batch}` : ""}
                    </span>
                    <span className="poultry-log-date">{formatPlantedDate(entry.date)}</span>
                    {isAdmin ? (
                      <button
                        type="button"
                        className="link-button link-button--danger"
                        onClick={() => onRemoveLog(entry.id)}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                  <p className="poultry-log-comment">
                    {entry.comment || "No comment recorded."}
                  </p>
                </li>
              ))}
            </ul>
          )
        }
      />
    </div>
  );
}

/* Expenses ----------------------------------------------------------------- */

function PoultryExpenses({
  expenses,
  capital,
  expenseItems,
  batches,
  isAdmin,
  onAddExpense,
  onRemoveExpense,
  onAddExpenseItem,
}: {
  expenses: PoultryExpense[];
  capital: PoultryCapital[];
  expenseItems: string[];
  batches: string[];
  isAdmin: boolean;
  onAddExpense: (input: PoultryExpenseInput) => void;
  onRemoveExpense: (id: string) => void;
  onAddExpenseItem: (name: string) => void;
}) {
  const [item, setItem] = useState(expenseItems[0] ?? "Feed");
  const [amount, setAmount] = useState(0);
  const [datePurchased, setDatePurchased] = useState(todayIso());
  const [notes, setNotes] = useState("");
  const [newItem, setNewItem] = useState("");
  const [capitalId, setCapitalId] = useState("");
  const [batch, setBatch] = useState("");

  const loans = useMemo(() => capital.filter((entry) => entry.kind === "loan"), [capital]);
  const isRepayment = item === POULTRY_LOAN_REPAYMENT_ITEM;
  const selectedLoan = loans.find((loan) => loan.id === capitalId) ?? null;
  const canSave =
    item.trim().length > 0 && amount > 0 && (!isRepayment || Boolean(selectedLoan));
  const total = totalPoultryExpenses(expenses);
  const ordered = useMemo(
    () =>
      [...expenses].sort(
        (a, b) => b.datePurchased.localeCompare(a.datePurchased) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [expenses],
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    onAddExpense({
      item,
      amount,
      datePurchased,
      notes,
      branchId: "",
      batch: batch.trim() || undefined,
      capitalId: isRepayment && capitalId ? capitalId : undefined,
    });
    setAmount(0);
    setNotes("");
    setCapitalId("");
    setDatePurchased(todayIso());
  }

  function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newItem.trim();
    if (!trimmed) return;
    onAddExpenseItem(trimmed);
    setItem(trimmed);
    setNewItem("");
  }

  return (
    <div className="poultry-body">
      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Log a poultry expense</h3>
            <span className="card-kicker">New record</span>
          </div>
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-expense-item">Item</label>
              </div>
              <select
                id="poultry-expense-item"
                className="select-input"
                value={item}
                onChange={(event) => {
                  setItem(event.target.value);
                  if (event.target.value !== POULTRY_LOAN_REPAYMENT_ITEM) setCapitalId("");
                }}
              >
                {expenseItems.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-expense-batch">Batch</label>
                <span className="field-hint">Optional · shared with bird sales</span>
              </div>
              <select
                id="poultry-expense-batch"
                className="select-input"
                value={batch}
                onChange={(event) => setBatch(event.target.value)}
              >
                <option value="">No batch</option>
                {batches.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {isRepayment ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-expense-loan">Loan being repaid</label>
                  <span className="field-hint">Deducted from what is still owed</span>
                </div>
                {loans.length === 0 ? (
                  <p className="field-hint field-hint--block">
                    No loans recorded yet. Add the owner loan on the Investments &amp; loans tab
                    first, then record its repayment here.
                  </p>
                ) : (
                  <select
                    id="poultry-expense-loan"
                    className="select-input"
                    value={capitalId}
                    onChange={(event) => setCapitalId(event.target.value)}
                  >
                    <option value="">Choose the loan…</option>
                    {loans.map((loan) => (
                      <option key={loan.id} value={loan.id}>
                        {loan.name} · {formatCurrency(poultryCapitalOutstanding(loan, expenses))}{" "}
                        still owed
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : null}

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-expense-amount">Amount</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="poultry-expense-amount"
                  decimal
                  value={amount}
                  onChange={setAmount}
                  min={0}
                  max={9999999}
                  ariaLabel="Poultry expense amount in cedis"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-expense-date">Date purchased</label>
                </div>
                <input
                  id="poultry-expense-date"
                  type="date"
                  className="date-input"
                  value={datePurchased}
                  onChange={(event) => setDatePurchased(event.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-expense-notes">Comment</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="poultry-expense-notes"
                className="text-input text-area"
                rows={3}
                value={notes}
                placeholder="Supplier, quantity, invoice number…"
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!canSave}
            >
              Save expense
            </button>
          </form>
        </article>


        <article className="card">
          <div className="card-head">
            <h3>Add an item to the list</h3>
            <span className="card-kicker">Used by every poultry expense</span>
          </div>
          <p className="field-hint field-hint--block">
            Feed, vaccine and crates are built in. Add any other item once, then pick it from the
            Item list on every expense.
          </p>
          <form className="poultry-add-item" onSubmit={addItem}>
            <input
              type="text"
              className="text-input"
              value={newItem}
              maxLength={40}
              placeholder="e.g. Wood shavings"
              aria-label="New poultry expense item"
              onChange={(event) => setNewItem(event.target.value)}
            />
            <button
              type="submit"
              className="button-ghost button-ghost--small"
              disabled={!newItem.trim()}
            >
              Add item
            </button>
          </form>
          <div className="poultry-items">
            {expenseItems.map((option) => (
              <span key={option} className="chip chip--soft">
                {option}
              </span>
            ))}
          </div>
        </article>
      </div>


      <RecordAnalytics
        title="Poultry expense analytics"
        kicker={formatCurrency(total)}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Poultry expenses</span>
              <span className="summary-value">{formatCurrency(total)}</span>
              <span className="summary-sub">
                {formatCount(expenses.length)} {expenses.length === 1 ? "entry" : "entries"}
              </span>
            </div>
          </div>
        }
        empty="No poultry expenses captured yet."
        bars={ordered.map((expense) => ({
          label: `${expense.item} · ${formatPlantedDate(expense.datePurchased)}`,
          value: expense.amount,
          display: formatCurrency(expense.amount),
        }))}
        table={
        <div className="sales-table-wrap">
          <table className="sales-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Item</th>
                <th scope="col" className="num">
                  Amount
                </th>
                <th scope="col">Comment</th>
                {isAdmin ? <th scope="col">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {ordered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} className="sales-empty">
                    No poultry expenses captured yet.
                  </td>
                </tr>
              ) : (
                ordered.map((expense) => (
                  <tr key={expense.id}>
                    <td className="sale-date">{formatPlantedDate(expense.datePurchased)}</td>
                    <td>
                      {expense.item}
                      {expense.batch ? (
                        <span className="poultry-capital-note">{expense.batch}</span>
                      ) : null}
                      {expense.capitalId ? (
                        <span className="poultry-capital-note">
                          Repaying{" "}
                          {capital.find((entry) => entry.id === expense.capitalId)?.name ?? "loan"}
                        </span>
                      ) : null}
                    </td>
                    <td className="num sale-total">{formatCurrency(expense.amount)}</td>
                    <td className="poultry-expense-note">
                      {expense.notes || "—"}
                    </td>
                    {isAdmin ? (
                      <td>
                        <button
                          type="button"
                          className="link-button link-button--danger"
                          onClick={() => onRemoveExpense(expense.id)}
                        >
                          Delete
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        }
      />
    </div>
  );
}

/* Investments & loans ------------------------------------------------------ */

function PoultryCapitalPanel({
  capital,
  expenses,
  isAdmin,
  onAddCapital,
  onRemoveCapital,
}: {
  capital: PoultryCapital[];
  expenses: PoultryExpense[];
  isAdmin: boolean;
  onAddCapital: (input: PoultryCapitalInput) => void;
  onRemoveCapital: (id: string) => void;
}) {
  const [kind, setKind] = useState<PoultryCapitalKind>("investment");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");

  const summary = useMemo(() => poultryCapitalSummary(capital, expenses), [capital, expenses]);
  const ordered = useMemo(
    () =>
      [...capital].sort(
        (a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [capital],
  );
  const canSave = amount > 0 && name.trim().length > 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    onAddCapital({
      kind,
      name: name.trim(),
      amount,
      date,
      purpose,
      notes,
      branchId: "",
    });
    setName("");
    setAmount(0);
    setPurpose("");
    setNotes("");
    setDate(todayIso());
  }

  return (
    <div className="poultry-body">
      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Record money put into poultry</h3>
            <span className="card-kicker">New record</span>
          </div>

          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-capital-kind">Type</label>
              </div>
              <select
                id="poultry-capital-kind"
                className="select-input"
                value={kind}
                onChange={(event) => setKind(event.target.value as PoultryCapitalKind)}
              >
                <option value="investment">Owner investment</option>
                <option value="loan">Loan to be repaid</option>
              </select>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-capital-name">
                  {kind === "loan" ? "Lender" : "Investor"}
                </label>
                <span className="field-hint">Owner or outside party</span>
              </div>
              <input
                id="poultry-capital-name"
                type="text"
                className="text-input"
                value={name}
                placeholder="e.g. Owner"
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-capital-amount">Amount</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="poultry-capital-amount"
                  decimal
                  value={amount}
                  onChange={setAmount}
                  min={0}
                  max={99999999}
                  ariaLabel="Amount put into poultry in cedis"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-capital-date">Date</label>
                </div>
                <input
                  id="poultry-capital-date"
                  type="date"
                  className="date-input"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-capital-purpose">Purpose</label>
                <span className="field-hint">Optional</span>
              </div>
              <input
                id="poultry-capital-purpose"
                type="text"
                className="text-input"
                value={purpose}
                placeholder="e.g. Day-old chicks and feed"
                onChange={(event) => setPurpose(event.target.value)}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-capital-notes">Comment</label>
                <span className="field-hint">Optional</span>
              </div>
              <textarea
                id="poultry-capital-notes"
                className="text-input text-area"
                rows={2}
                value={notes}
                placeholder="Agreed repayment plan, reference…"
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!canSave}
            >
              Save {kind === "loan" ? "loan" : "investment"}
            </button>
          </form>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>How repayments work</h3>
            <span className="card-kicker">Guide</span>
          </div>
          <ul className="poultry-guide">
            <li>
              An <strong>owner investment</strong> is money put into the poultry business. It is
              documented here and is not repaid through expenses.
            </li>
            <li>
              A <strong>loan</strong> carries a balance. Record it here first so the money is
              documented against the business.
            </li>
            <li>
              To pay a loan back, open <strong>Expenses</strong>, pick the{" "}
              <strong>{POULTRY_LOAN_REPAYMENT_ITEM}</strong> item and choose which loan the money
              settles. The repayment is an expense and comes off that loan's balance.
            </li>
            <li>
              Deleting a repayment returns the money to the loan balance; deleting the loan leaves
              its recorded repayments in the expense ledger.
            </li>
          </ul>
        </article>
      </div>

      <RecordAnalytics
        title="Investment &amp; loan analytics"
        kicker={`${formatCount(ordered.length)} ${ordered.length === 1 ? "record" : "records"}`}
        summary={
          <div className="sales-summary">
            <div className="summary-stat">
              <span className="summary-label">Owner investment</span>
              <span className="summary-value">{formatCurrency(summary.invested)}</span>
              <span className="summary-sub">Capital put in, not repaid</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Loans received</span>
              <span className="summary-value">{formatCurrency(summary.loaned)}</span>
              <span className="summary-sub">Owner or outside lender</span>
            </div>
            <div className="summary-stat">
              <span className="summary-label">Repaid so far</span>
              <span className="summary-value">{formatCurrency(summary.repaid)}</span>
              <span className="summary-sub">Captured as poultry expenses</span>
            </div>
            <div className="summary-stat summary-stat--credit">
              <span className="summary-label">Still owed</span>
              <span className="summary-value">{formatCurrency(summary.outstanding)}</span>
              <span className="summary-sub">Loan balance after repayments</span>
            </div>
          </div>
        }
        empty="No owner investment or loan recorded yet."
        bars={ordered.map((entry) => ({
          label: `${entry.name} · ${poultryCapitalKindLabel(entry.kind)}`,
          value: entry.amount,
          display: formatCurrency(entry.amount),
        }))}
        table={
        ordered.length === 0 ? (
          <p className="log-empty">No owner investment or loan recorded yet.</p>
        ) : (
          <ul className="poultry-log-list">
            {ordered.map((entry) => {
              const repaid = poultryCapitalRepaid(entry.id, expenses);
              const outstanding = poultryCapitalOutstanding(entry, expenses);
              return (
                <li key={entry.id} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span
                      className={`poultry-log-kind ${
                        entry.kind === "loan"
                          ? "poultry-log-kind--mortality"
                          : "poultry-log-kind--eggs"
                      }`}
                    >
                      {poultryCapitalKindLabel(entry.kind)}
                    </span>
                    <span className="poultry-log-count">{formatCurrency(entry.amount)}</span>
                    <span className="poultry-log-date">{formatPlantedDate(entry.date)}</span>
                    {isAdmin ? (
                      <button
                        type="button"
                        className="link-button link-button--danger"
                        onClick={() => onRemoveCapital(entry.id)}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                  <p className="poultry-capital-name">
                    {entry.name}
                    {entry.purpose ? ` · ${entry.purpose}` : ""}
                  </p>
                  {entry.kind === "loan" ? (
                    <p className="poultry-capital-meta">
                      Repaid {formatCurrency(repaid)} · {formatCurrency(outstanding)} outstanding
                    </p>
                  ) : (
                    <p className="poultry-capital-meta">Owner capital · not repaid</p>
                  )}
                  {entry.notes ? <p className="poultry-log-comment">{entry.notes}</p> : null}
                </li>
              );
            })}
          </ul>
        )
        }
      />
    </div>
  );
}

/* Daily tasks & flock setup ------------------------------------------------ */

function PoultryDaily({
  flock,
  logs,
  birdSales,
  batches,
  taskChecks,
  onSaveFlock,
  onAddBatch,
  onSaveBatch,
  onToggleTask,
}: {
  flock: PoultryFlock;
  logs: PoultryLogEntry[];
  birdSales: PoultryBirdSale[];
  batches: PoultryBatch[];
  taskChecks: string[];
  onSaveFlock: (flock: PoultryFlock) => void;
  onAddBatch: (name: string, input?: Partial<PoultryFlock>) => void;
  onSaveBatch: (batch: PoultryBatch) => void;
  onToggleTask: (checkKey: string) => void;
}) {
  const today = todayIso();
  const [activeBatchId, setActiveBatchId] = useState(batches[0]?.id ?? "");
  const [saved, setSaved] = useState(false);
  const [newBatch, setNewBatch] = useState({
    name: "",
    hatchDate: today,
    birds: 250,
    breed: "Essar Layers",
  });

  const activeBatch = batches.find((batch) => batch.id === activeBatchId) ?? batches[0] ?? null;
  const targetFlock = activeBatch ? poultryBatchFlock(activeBatch) : flock;
  const batchLogs = activeBatch
    ? logs.filter((entry) => entry.batch === activeBatch.name)
    : logs;
  const batchBirdSales = activeBatch
    ? birdSales.filter((sale) => sale.batch === activeBatch.name)
    : birdSales;
  const alive = poultryBirdsAlive(targetFlock, batchLogs, batchBirdSales);
  const plan = useMemo(
    () => poultryDayPlan(targetFlock, alive, today),
    [targetFlock, alive, today],
  );
  const checkKey = (taskKey: string) =>
    activeBatch && plan
      ? poultryBatchTaskCheckKey(activeBatch.id, plan.date, taskKey)
      : plan
        ? poultryTaskCheckKey(plan.date, taskKey)
        : taskKey;
  const doneCount = plan
    ? plan.tasks.filter((task) => taskChecks.includes(checkKey(task.key))).length
    : 0;
  const upcomingDays = useMemo(() => {
    if (!targetFlock.hatchDate) return [];
    const todayNumber = plan?.day ?? 0;
    return poultryUpcomingPlan(targetFlock, alive, today, 21)
      .filter((day) => day.day > todayNumber && day.tasks.length > 0)
      .slice(0, 10);
  }, [targetFlock, alive, today, plan]);

  function save(input: PoultryFlock) {
    if (!input.hatchDate) return;
    if (activeBatch) onSaveBatch({ ...activeBatch, ...input });
    else onSaveFlock(input);
    setSaved(true);
  }

  function addBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newBatch.name.trim()) return;
    onAddBatch(newBatch.name.trim(), {
      hatchDate: newBatch.hatchDate,
      birds: newBatch.birds,
      breed: newBatch.breed,
    });
    setNewBatch({ name: "", hatchDate: today, birds: 250, breed: "Essar Layers" });
  }

  return (
    <div className="poultry-body">
      {plan ? (
        <div className="sales-summary">
          <div className="summary-stat">
            <span className="summary-label">Flock age</span>
            <span className="summary-value">Day {formatCount(plan.day)}</span>
            <span className="summary-sub">Week {plan.week} · {plan.feed.stage}</span>
          </div>
          <div className="summary-stat">
            <span className="summary-label">Birds on the farm</span>
            <span className="summary-value">{formatCount(alive)}</span>
            <span className="summary-sub">of {formatCount(targetFlock.birds)} placed</span>
          </div>
          <div className="summary-stat">
            <span className="summary-label">Feed today</span>
            <span className="summary-value">{plan.feed.dailyKg.toFixed(2)} kg</span>
            <span className="summary-sub">
              {plan.feed.gramsPerBird} g/bird · {plan.feed.weeklyKg.toFixed(2)} kg this week
            </span>
          </div>
          <div className="summary-stat summary-stat--credit">
            <span className="summary-label">Care tasks today</span>
            <span className="summary-value">
              {doneCount}/{plan.tasks.length}
            </span>
            <span className="summary-sub">
              {plan.tasks.length === 0 ? "Plain water today" : "Tick each one as it is done"}
            </span>
          </div>
        </div>
      ) : null}

      {alive <= 0 && targetFlock.hatchDate ? (
        <p className="poultry-sold-out" role="status">
          All {formatCount(targetFlock.birds)} birds are recorded as sold or lost, so the daily feed
          and care notifications have stopped.
        </p>
      ) : null}

      {batches.length > 0 ? (
        <div className="poultry-batch-bar">
          <label className="field">
            <span className="field-label">Batch</span>
            <select
              className="select-input"
              value={activeBatch?.id ?? ""}
              onChange={(event) => setActiveBatchId(event.target.value)}
            >
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.name} · {formatCount(batch.birds)} birds
                </option>
              ))}
            </select>
          </label>
          <span className="chip chip--soft">
            {activeBatch?.hatchDate ? `Hatched ${formatPlantedDate(activeBatch.hatchDate)}` : "No hatch date"}
          </span>
        </div>
      ) : null}

      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>{targetFlock.hatchDate ? "Today's task list" : "Set up the flock"}</h3>
            <span className="card-kicker">{formatPlantedDate(today)}</span>
          </div>

          {!plan ? (
            <p className="field-hint field-hint--block">
              {alive <= 0 && targetFlock.hatchDate
                ? "Every bird in this batch has been sold or lost, so its daily feed and care notifications have stopped. Start a new batch to begin a fresh schedule."
                : "Add the hatch date to start the daily feed and vaccination notifications. The feed totals use the birds still on the farm, so they follow mortality and bird sales."}
            </p>
          ) : alive <= 0 ? (
            <p className="log-empty">No tasks left — the flock has been sold.</p>
          ) : (
            <div className="poultry-today">
              <ul className="poultry-task-list">
                <li className={`poultry-task ${plan.tasks.length === 0 ? "poultry-task--info" : ""}`}>
                  <span className="poultry-task-feed">
                    <strong>Feed {plan.feed.dailyKg.toFixed(2)} kg</strong>
                    <span>
                      {plan.feed.gramsPerBird} g per bird · week {plan.week} · {plan.feed.stage}
                    </span>
                  </span>
                </li>
                {plan.tasks.length === 0 ? (
                  <li className="poultry-task poultry-task--info">
                    <span className="poultry-task-feed">
                      <strong>Plain water</strong>
                      <span>No vaccination or medication scheduled for today.</span>
                    </span>
                  </li>
                ) : (
                  plan.tasks.map((task) => {
                    const key = checkKey(task.key);
                    const done = taskChecks.includes(key);
                    return (
                      <li key={task.key}>
                        <label className={`poultry-task ${done ? "poultry-task--done" : ""}`}>
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => onToggleTask(key)}
                          />
                          <span className="poultry-task-body">
                            <span className="poultry-task-title">
                              {task.title}
                              <span className={`poultry-task-tag poultry-task-tag--${task.kind}`}>
                                {task.kind}
                              </span>
                            </span>
                            <span className="poultry-task-detail">{task.detail}</span>
                            {task.antiStress ? (
                              <span className="poultry-task-detail">
                                Give anti-stress after this task.
                              </span>
                            ) : null}
                          </span>
                        </label>
                      </li>
                    );
                  })
                )}
              </ul>
              <p className="field-hint">
                Plain water on intervening days. Antibiotics only under veterinary prescription.
              </p>
            </div>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>{activeBatch ? `${activeBatch.name} setup` : "Flock setup"}</h3>
            <span className="card-kicker">Drives every daily task</span>
          </div>
          <FlockForm
            key={activeBatch?.id ?? "legacy-flock"}
            flock={targetFlock}
            saved={saved}
            onSubmit={(input) => {
              setSaved(false);
              save(input);
            }}
            savedNote={Boolean(activeBatch)}
          />
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Add a batch</h3>
            <span className="card-kicker">
              {batches.length} {batches.length === 1 ? "batch" : "batches"} on this farm
            </span>
          </div>
          <form className="stack-form" onSubmit={addBatch}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-batch-name">Batch name</label>
              </div>
              <input
                id="poultry-batch-name"
                type="text"
                className="text-input"
                value={newBatch.name}
                maxLength={40}
                placeholder="e.g. Batch 2 · April"
                onChange={(event) =>
                  setNewBatch((current) => ({ ...current, name: event.target.value }))
                }
              />
            </div>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-batch-date">Hatch date (day 1)</label>
                </div>
                <input
                  id="poultry-batch-date"
                  type="date"
                  className="date-input"
                  value={newBatch.hatchDate}
                  onChange={(event) =>
                    setNewBatch((current) => ({ ...current, hatchDate: event.target.value }))
                  }
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="poultry-batch-birds">Birds placed</label>
                </div>
                <NumberInput
                  id="poultry-batch-birds"
                  value={newBatch.birds}
                  onChange={(birds) => setNewBatch((current) => ({ ...current, birds }))}
                  min={0}
                  max={999999}
                  ariaLabel="Birds placed in the new batch"
                />
              </div>
            </div>
            <div className="field">
              <div className="field-label">
                <label htmlFor="poultry-batch-breed">Breed</label>
              </div>
              <input
                id="poultry-batch-breed"
                type="text"
                className="text-input"
                value={newBatch.breed}
                maxLength={40}
                onChange={(event) =>
                  setNewBatch((current) => ({ ...current, breed: event.target.value }))
                }
              />
            </div>
            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!newBatch.name.trim()}
            >
              Add batch to this poultry farm
            </button>
            <p className="field-hint">
              Each batch keeps its own birds, hatch date, feed totals and daily task list.
            </p>
          </form>
        </article>
      </div>

      {batches.length > 0 ? (
        <article className="card">
          <div className="card-head">
            <h3>Batches on this farm</h3>
            <span className="card-kicker">Each batch keeps its own schedule</span>
          </div>
          <ul className="poultry-log-list">
            {batches.map((batch) => {
              const batchFlock = poultryBatchFlock(batch);
              const batchLogsFor = logs.filter((entry) => entry.batch === batch.name);
              const batchSalesFor = birdSales.filter((sale) => sale.batch === batch.name);
              const batchAlive = poultryBirdsAlive(batchFlock, batchLogsFor, batchSalesFor);
              const batchPlan = poultryDayPlan(batchFlock, batchAlive, today);
              const doneTasks = batchPlan
                ? batchPlan.tasks.filter((task) =>
                    taskChecks.includes(
                      poultryBatchTaskCheckKey(batch.id, batchPlan.date, task.key),
                    ),
                  ).length
                : 0;
              return (
                <li key={batch.id} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">
                      {batch.name}
                      {batch.id === activeBatch?.id ? " · viewing" : ""}
                    </span>
                    <span className="poultry-log-count">
                      {batchPlan ? `Day ${batchPlan.day}` : "No hatch date"} ·{" "}
                      {formatCount(batchAlive)} birds
                    </span>
                    <span className="poultry-log-date">
                      {batchPlan
                        ? `${batchPlan.feed.dailyKg.toFixed(2)} kg feed today`
                        : batchAlive <= 0
                          ? "Sold out"
                          : "Not scheduled"}
                    </span>
                    {batch.id !== activeBatch?.id ? (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => setActiveBatchId(batch.id)}
                      >
                        Open
                      </button>
                    ) : null}
                  </div>
                  <p className="poultry-capital-meta">
                    {batch.breed} · {formatCount(batch.birds)} placed
                    {batchPlan
                      ? ` · ${doneTasks}/${batchPlan.tasks.length} care tasks done`
                      : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </article>
      ) : null}

      {upcomingDays.length > 0 ? (
        <article className="card">
          <div className="card-head">
            <h3>Coming up</h3>
            <span className="card-kicker">Next three weeks</span>
          </div>
          <ul className="poultry-log-list">
            {upcomingDays.map((day) => (
              <li key={day.date} className="poultry-log-item">
                <div className="poultry-log-head">
                  <span className="poultry-log-kind poultry-log-kind--eggs">
                    Day {day.day} · Week {day.week}
                  </span>
                  <span className="poultry-log-date">{formatPlantedDate(day.date)}</span>
                </div>
                <ul className="poultry-task-list poultry-task-list--compact">
                  {day.tasks.map((task) => (
                    <li key={task.key} className="poultry-task poultry-task--info">
                      <span className="poultry-task-feed">
                        <strong>{task.title}</strong>
                        <span>{task.antiStress ? "Anti-stress afterwards" : task.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
    </div>
  );
}

/* Flock setup form -------------------------------------------------------- */

function FlockForm({
  flock,
  saved,
  savedNote,
  onSubmit,
}: {
  flock: PoultryFlock;
  saved: boolean;
  savedNote: boolean;
  onSubmit: (flock: PoultryFlock) => void;
}) {
  const [hatchDate, setHatchDate] = useState(flock.hatchDate);
  const [birds, setBirds] = useState(flock.birds);
  const [breed, setBreed] = useState(flock.breed);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hatchDate) return;
    onSubmit({
      hatchDate,
      birds: Math.max(0, Math.floor(birds)),
      breed: breed.trim() || "Essar Layers",
    });
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <div className="field">
        <div className="field-label">
          <label htmlFor="poultry-hatch-date">Hatch date (day 1)</label>
        </div>
        <input
          id="poultry-hatch-date"
          type="date"
          className="date-input"
          value={hatchDate}
          onChange={(event) => setHatchDate(event.target.value)}
        />
      </div>
      <div className="field-row">
        <div className="field">
          <div className="field-label">
            <label htmlFor="poultry-flock-birds">Birds placed</label>
          </div>
          <NumberInput
            id="poultry-flock-birds"
            value={birds}
            onChange={setBirds}
            min={0}
            max={999999}
            ariaLabel="Birds placed on day 1"
          />
        </div>
        <div className="field">
          <div className="field-label">
            <label htmlFor="poultry-breed">Breed</label>
          </div>
          <input
            id="poultry-breed"
            type="text"
            className="text-input"
            value={breed}
            maxLength={40}
            onChange={(event) => setBreed(event.target.value)}
          />
        </div>
      </div>
      <button type="submit" className="button-primary button-primary--block" disabled={!hatchDate}>
        {flock.hatchDate ? "Save flock setup" : "Start daily tasks"}
      </button>
      {saved ? (
        <p className="save-note" role="status">
          ✓ Flock updated. Tasks start from the hatch date.
        </p>
      ) : null}
      <p className="field-hint">
        {savedNote
          ? "This batch keeps its own feed totals and daily task list."
          : "Baseline is 250 Essar Layers; change the figure and every feed total scales with it."}
      </p>
    </form>
  );
}

/* Analysis ---------------------------------------------------------------- */

type AnalysisPeriod = "month" | "quarter" | "year" | "all";

const PERIODS: { id: AnalysisPeriod; label: string; days: number | null }[] = [
  { id: "month", label: "Last 30 days", days: 30 },
  { id: "quarter", label: "Last 90 days", days: 90 },
  { id: "year", label: "Year to date", days: 365 },
  { id: "all", label: "All time", days: null },
];

function analysisStart(period: AnalysisPeriod): string {
  if (period === "year") return `${new Date().getFullYear()}-01-01`;
  const days = PERIODS.find((item) => item.id === period)?.days ?? null;
  if (days === null) return "0000-01-01";
  const date = new Date(Date.now() - (days - 1) * 86400000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function PoultryAnalysis({
  sales,
  birdSales,
  logs,
  expenses,
  capital,
  batches,
  flock,
}: {
  sales: PoultrySale[];
  birdSales: PoultryBirdSale[];
  logs: PoultryLogEntry[];
  expenses: PoultryExpense[];
  capital: PoultryCapital[];
  batches: PoultryBatch[];
  flock: PoultryFlock;
}) {
  const [period, setPeriod] = useState<AnalysisPeriod>("month");
  const from = analysisStart(period);
  const inRange = (value: string) => (value || "").slice(0, 10) >= from;

  const periodSales = useMemo(() => sales.filter((sale) => inRange(sale.dateSold)), [sales, from]);
  const periodBirdSales = useMemo(
    () => birdSales.filter((sale) => inRange(sale.dateSold)),
    [birdSales, from],
  );
  const periodLogs = useMemo(() => logs.filter((entry) => inRange(entry.date)), [logs, from]);
  const periodExpenses = useMemo(
    () => expenses.filter((expense) => inRange(expense.datePurchased)),
    [expenses, from],
  );

  const summary = poultrySalesSummary(periodSales);
  const birdSummary = poultryBirdSalesSummary(periodBirdSales);
  const capitalSummary = poultryCapitalSummary(capital, expenses);
  const birdsLost = periodLogs
    .filter((entry) => entry.kind === "mortality")
    .reduce((total, entry) => total + entry.count, 0);
  const eggsDamaged = periodLogs
    .filter((entry) => entry.kind === "damaged-eggs")
    .reduce((total, entry) => total + entry.count, 0);
  const revenue = round2(summary.totalSales + birdSummary.total);
  const expenseTotal = totalPoultryExpenses(periodExpenses);
  const net = round2(revenue - expenseTotal);
  const averageCrate = summary.crates > 0 ? round2(summary.totalSales / summary.crates) : 0;
  const collectionRate =
    summary.totalSales > 0 ? round2((summary.totalCash / summary.totalSales) * 100) : 0;

  const customers = useMemo(() => {
    const map = new Map<string, { name: string; crates: number; total: number; credit: number }>();
    for (const sale of periodSales) {
      const key = `${sale.customerName.trim().toLowerCase()}||${sale.customerContact.trim().toLowerCase()}`;
      const entry =
        map.get(key) ?? {
          name: sale.customerName.trim() || "Walk-in customer",
          crates: 0,
          total: 0,
          credit: 0,
        };
      entry.crates += sale.crates;
      entry.total = round2(entry.total + poultrySaleTotal(sale));
      entry.credit = round2(entry.credit + sale.creditAmount);
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 6);
  }, [periodSales]);

  const expenseItems = useMemo(() => {
    const map = new Map<string, number>();
    for (const expense of periodExpenses) {
      map.set(expense.item, round2((map.get(expense.item) ?? 0) + expense.amount));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [periodExpenses]);

  const batchRows = batches.map((batch) => {
    const batchFlock = poultryBatchFlock(batch);
    const alive = poultryBirdsAlive(
      batchFlock,
      logs.filter((entry) => entry.batch === batch.name),
      birdSales.filter((sale) => sale.batch === batch.name),
    );
    const sold = periodBirdSales
      .filter((sale) => sale.batch === batch.name)
      .reduce((total, sale) => total + sale.birds, 0);
    return { batch, alive, sold };
  });

  return (
    <div className="poultry-body">
      <div className="poultry-batch-bar">
        <label className="field">
          <span className="field-label">Analysis period</span>
          <select
            className="select-input"
            value={period}
            onChange={(event) => setPeriod(event.target.value as AnalysisPeriod)}
          >
            {PERIODS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <span className="chip chip--soft">
          {formatCount(periodSales.length)} egg receipts · {formatCount(periodBirdSales.length)} bird
          sales
        </span>
      </div>

      <div className="sales-summary">
        <div className="summary-stat">
          <span className="summary-label">Revenue</span>
          <span className="summary-value">{formatCurrency(revenue)}</span>
          <span className="summary-sub">Eggs + birds in this period</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Poultry expenses</span>
          <span className="summary-value">{formatCurrency(expenseTotal)}</span>
          <span className="summary-sub">{formatCount(periodExpenses.length)} entries</span>
        </div>
        <div className="summary-stat summary-stat--credit">
          <span className="summary-label">Net position</span>
          <span className="summary-value">{formatCurrency(net)}</span>
          <span className="summary-sub">Revenue − expenses</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Cash collection</span>
          <span className="summary-value">{collectionRate.toFixed(1)}%</span>
          <span className="summary-sub">{formatCurrency(summary.totalCredit)} still on credit</span>
        </div>
      </div>

      <div className="sales-summary">
        <div className="summary-stat">
          <span className="summary-label">Crates sold</span>
          <span className="summary-value">{formatCount(summary.crates)}</span>
          <span className="summary-sub">{formatCount(summary.eggs)} eggs</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Average crate price</span>
          <span className="summary-value">{formatCurrency(averageCrate)}</span>
          <span className="summary-sub">Across every egg receipt</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Birds sold</span>
          <span className="summary-value">{formatCount(birdSummary.birds)}</span>
          <span className="summary-sub">{formatCurrency(birdSummary.total)}</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Losses</span>
          <span className="summary-value">
            {formatCount(birdsLost)} / {formatCount(eggsDamaged)}
          </span>
          <span className="summary-sub">Birds lost / eggs damaged</span>
        </div>
      </div>

      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Top customers</h3>
            <span className="card-kicker">By purchase value</span>
          </div>
          {customers.length === 0 ? (
            <p className="log-empty">No egg sales in this period.</p>
          ) : (
            <ul className="poultry-log-list">
              {customers.map((customer) => (
                <li key={customer.name} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">{customer.name}</span>
                    <span className="poultry-log-count">{formatCurrency(customer.total)}</span>
                    <span className="poultry-log-date">{formatCount(customer.crates)} crates</span>
                  </div>
                  <p className="poultry-capital-meta">
                    {customer.credit > 0
                      ? `${formatCurrency(customer.credit)} still owing`
                      : "Paid in full"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Cost breakdown</h3>
            <span className="card-kicker">{formatCurrency(expenseTotal)}</span>
          </div>
          {expenseItems.length === 0 ? (
            <p className="log-empty">No poultry expenses in this period.</p>
          ) : (
            <ul className="poultry-log-list">
              {expenseItems.map(([item, amount]) => (
                <li key={item} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">{item}</span>
                    <span className="poultry-log-count">{formatCurrency(amount)}</span>
                    <span className="poultry-log-date">
                      {expenseTotal > 0 ? `${Math.round((amount / expenseTotal) * 100)}%` : "—"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Batch performance</h3>
            <span className="card-kicker">
              {batches.length > 0 ? `${batches.length} batches` : "Single flock"}
            </span>
          </div>
          {batchRows.length === 0 ? (
            <ul className="poultry-log-list">
              <li className="poultry-log-item">
                <div className="poultry-log-head">
                  <span className="poultry-log-kind poultry-log-kind--eggs">Whole farm</span>
                  <span className="poultry-log-count">
                    {formatCount(poultryBirdsAlive(flock, logs, birdSales))} birds
                  </span>
                  <span className="poultry-log-date">
                    {formatCurrency(birdSummary.total)} bird sales
                  </span>
                </div>
              </li>
            </ul>
          ) : (
            <ul className="poultry-log-list">
              {batchRows.map(({ batch, alive, sold }) => (
                <li key={batch.id} className="poultry-log-item">
                  <div className="poultry-log-head">
                    <span className="poultry-log-kind poultry-log-kind--eggs">{batch.name}</span>
                    <span className="poultry-log-count">{formatCount(alive)} birds left</span>
                    <span className="poultry-log-date">{formatCount(sold)} sold in period</span>
                  </div>
                  <p className="poultry-capital-meta">
                    {formatCount(batch.birds)} placed · {batch.breed}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      <article className="card">
        <div className="card-head">
          <h3>Owner capital & loans</h3>
          <span className="card-kicker">All time</span>
        </div>
        <div className="sales-summary">
          <div className="summary-stat">
            <span className="summary-label">Invested</span>
            <span className="summary-value">{formatCurrency(capitalSummary.invested)}</span>
            <span className="summary-sub">Owner money, not repaid</span>
          </div>
          <div className="summary-stat">
            <span className="summary-label">Loans received</span>
            <span className="summary-value">{formatCurrency(capitalSummary.loaned)}</span>
            <span className="summary-sub">{formatCurrency(capitalSummary.repaid)} repaid</span>
          </div>
          <div className="summary-stat summary-stat--credit">
            <span className="summary-label">Loans outstanding</span>
            <span className="summary-value">{formatCurrency(capitalSummary.outstanding)}</span>
            <span className="summary-sub">Still owed to lenders</span>
          </div>
        </div>
      </article>
    </div>
  );
}
