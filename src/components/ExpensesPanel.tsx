import { useMemo, useState, type FormEvent } from "react";
import {
  WALLETS,
  branchName,
  defaultWalletForCategory,
  formatCurrency,
  formatPlantedDate,
  netProfit,
  percentOf,
  round2,
  todayIso,
  totalExpenses,
  walletName,
  type Branch,
  type Expense,
  type FarmProfile,
  type ExpenseInput,
  type Investment,
  type InvestmentInput,
  type AssetPayoutRole,
  type RevenueAsset,
  type Sale,
  type Staff,
  type WalletConfig,
  type WalletId,
  type WalletLedgerEntry,
} from "../types";
import AssetWallet from "./AssetWallet";
import FarmProfileCard from "./FarmProfileCard";
import ExpenseCharts from "./ExpenseCharts";
import NumberInput from "./NumberInput";
import WalletOverview from "./WalletOverview";

type Props = {
  expenses: Expense[];
  allExpenses: Expense[];
  allSales: Sale[];
  branches: Branch[];
  activeBranchId: string | null;
  categories: string[];
  salesTotal: number;
  ledger: WalletLedgerEntry[];
  walletConfig: WalletConfig;
  completedSales: number;
  creditSales: number;
  investments: Investment[];
  canEdit: boolean;
  farm: FarmProfile;
  onUpdateFarm: (patch: Partial<FarmProfile>) => void;
  onAddExpense: (input: ExpenseInput) => void;
  onApproveExpense: (id: string) => void;
  onUpdateExpense: (id: string, input: ExpenseInput) => void;
  onRemoveExpense: (id: string) => void;
  onAddCategory: (name: string) => void;
  onSaveWalletConfig: (config: WalletConfig) => void;
  onAddInvestment: (input: InvestmentInput) => void;
  onRepayInvestment: (
    investmentId: string,
    amount: number,
    date: string,
    note: string,
  ) => void;
  onRemoveInvestment: (id: string) => void;
  assets: RevenueAsset[];
  specialPartners: Staff[];
  onSetupAsset: (
    id: string,
    patch: {
      purchased: boolean;
      purchaseDate: string;
      defaultDailyTarget: number;
      initialCredit: number;
    },
  ) => void;
  onLogAssetSale: (
    id: string,
    input: { date: string; driverName: string; target: number; actual: number; notes: string },
  ) => void;
  onRemoveAssetSale: (id: string, entryId: string) => void;
  onRepayAssetCredit: (id: string, amount: number, date: string, note: string) => void;
  onAssetMaintenance: (
    id: string,
    input: { amount: number; date: string; note: string; item: string; loanTopUp: boolean },
  ) => void;
  onPayAssetShare: (id: string, role: AssetPayoutRole, amount: number, note: string) => void;
};

type Draft = {
  category: string;
  amount: number;
  datePurchased: string;
  notes: string;
  branchId: string;
  walletId: WalletId;
  nutrient: boolean;
};

const CUSTOM = "__custom";

type ExpenseSection = "overview" | "wallets" | "asset" | "log" | "history";

const EXPENSE_SECTIONS: { id: ExpenseSection; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "wallets", label: "Wallets & investments" },
  { id: "asset", label: "🛺 Asset wallet" },
  { id: "log", label: "Log an expense" },
  { id: "history", label: "Expense log" },
];

function freshDraft(category: string, branchId: string): Draft {
  return {
    category,
    amount: 0,
    datePurchased: todayIso(),
    notes: "",
    branchId,
    walletId: defaultWalletForCategory(category),
    nutrient: category.toLowerCase().includes("nutrient"),
  };
}

/**
 * Operational costs: log what each branch spends, compare branches, and watch
 * the net profit figure change against logged sales.
 */
export default function ExpensesPanel({
  expenses,
  allExpenses,
  allSales,
  branches,
  activeBranchId,
  categories,
  salesTotal,
  ledger,
  walletConfig,
  completedSales,
  creditSales,
  investments,
  canEdit,
  farm,
  onUpdateFarm,
  onAddExpense,
  onApproveExpense,
  onUpdateExpense,
  onRemoveExpense,
  onAddCategory,
  onSaveWalletConfig,
  onAddInvestment,
  onRepayInvestment,
  onRemoveInvestment,
  assets,
  specialPartners,
  onSetupAsset,
  onLogAssetSale,
  onRemoveAssetSale,
  onRepayAssetCredit,
  onAssetMaintenance,
  onPayAssetShare,
}: Props) {
  const defaultBranchId = activeBranchId ?? branches[0]?.id ?? "";
  const [draft, setDraft] = useState<Draft>(() =>
    freshDraft(categories[0] ?? "", activeBranchId ?? branches[0]?.id ?? ""),
  );
  const [customCategory, setCustomCategory] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [savedWallet, setSavedWallet] = useState<WalletId | null>(null);
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterWallet, setFilterWallet] = useState<"all" | WalletId>("all");
  const [search, setSearch] = useState("");
  const [section, setSection] = useState<ExpenseSection>("overview");

  const spent = totalExpenses(expenses);
  const profit = netProfit(salesTotal, expenses);
  const expenseShare = percentOf(spent, salesTotal);
  const profitMargin = percentOf(profit, salesTotal);
  const usingCustom = draft.category === CUSTOM;
  const resolvedCategory = usingCustom ? customCategory.trim() : draft.category;
  const canSave = resolvedCategory.length > 0 && draft.amount > 0;

  const ordered = useMemo(
    () =>
      [...expenses].sort(
        (a, b) => b.datePurchased.localeCompare(a.datePurchased) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [expenses],
  );

  const query = search.trim().toLowerCase();
  const visible = ordered.filter((expense) => {
    if (filterCategory !== "all" && expense.category !== filterCategory) return false;
    if (filterWallet !== "all" && expense.walletId !== filterWallet) return false;
    if (!query) return true;
    return [expense.category, expense.item, expense.notes]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  const categoryTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const expense of expenses) {
      totals.set(expense.category, round2((totals.get(expense.category) ?? 0) + expense.amount));
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const largestCategory = categoryTotals[0] ?? null;

  function change(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setSaved(false);
  }

  function reset() {
    setDraft(freshDraft(categories[0] ?? "", defaultBranchId));
    setCustomCategory("");
    setEditingId(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    if (usingCustom) onAddCategory(resolvedCategory);
    const input: ExpenseInput = {
      category: resolvedCategory,
      item: "",
      amount: draft.amount,
      datePurchased: draft.datePurchased || todayIso(),
      notes: draft.notes.trim(),
      branchId: draft.branchId || defaultBranchId,
      walletId: draft.walletId,
      nutrient: draft.walletId === "planting" ? draft.nutrient : false,
    };
    if (editingId) {
      onUpdateExpense(editingId, input);
      reset();
      return;
    }
    onAddExpense(input);
    setSavedWallet(input.walletId ?? draft.walletId);
    reset();
    setSaved(true);
  }

  function startEdit(expense: Expense) {
    setSection("log");
    setEditingId(expense.id);
    setSaved(false);
    setCustomCategory(categories.includes(expense.category) ? "" : expense.category);
    setDraft({
      category: categories.includes(expense.category) ? expense.category : CUSTOM,
      amount: expense.amount,
      datePurchased: expense.datePurchased,
      notes: expense.notes,
      branchId: expense.branchId,
      walletId: expense.walletId,
      nutrient: expense.nutrient,
    });
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🧾
          </span>
          <div>
            <h2 className="panel-title">Expenses</h2>
            <p className="panel-sub">Operational costs, suppliers and net profit</p>
          </div>
        </div>
        <span className="chip">Costs</span>
      </div>

      <div className="crop-tabs sub-tabs" role="tablist" aria-label="Expense sections">
        {EXPENSE_SECTIONS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={section === entry.id}
            className="crop-tab sub-tab"
            onClick={() => setSection(entry.id)}
          >
            {entry.label}
            {entry.id === "history" ? (
              <span className="sub-tab-count">{expenses.length}</span>
            ) : null}
          </button>
        ))}
      </div>

      {section === "overview" ? (
        <>
      <div className="sales-summary expense-summary">
        <div className="summary-stat">
          <span className="summary-label">Total expenses</span>
          <span className="summary-value">{formatCurrency(spent)}</span>
          <span className="summary-sub">
            {salesTotal > 0
              ? `${expenseShare}% of sales`
              : `${expenses.length} ${expenses.length === 1 ? "entry" : "entries"} logged`}
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Total sales</span>
          <span className="summary-value">{formatCurrency(salesTotal)}</span>
          <span className="summary-sub">
            {activeBranchId
              ? branchName(branches, activeBranchId)
              : "All branches · all crops combined"}
          </span>
        </div>
        <div className={`summary-stat ${profit < 0 ? "summary-stat--loss" : "summary-stat--profit"}`}>
          <span className="summary-label">Net profit</span>
          <span className="summary-value">{formatCurrency(profit)}</span>
          <span className="summary-sub">
            {salesTotal > 0 ? `${profitMargin}% profit margin` : "Total sales − total expenses"}
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Largest category</span>
          <span className="summary-value">
            {largestCategory ? formatCurrency(largestCategory[1]) : formatCurrency(0)}
          </span>
          <span className="summary-sub">
            {largestCategory
              ? `${largestCategory[0]} · ${percentOf(largestCategory[1], spent)}% of expenses`
              : "No costs logged yet"}
          </span>
        </div>
      </div>

        </>
      ) : null}

      <FarmProfileCard
        farm={farm}
        onUpdateFarm={onUpdateFarm}
        title="Farm details & logo"
        note="These details and the logo are printed on every receipt and statement, including client receipts."
      />

      {section === "wallets" ? (
      <WalletOverview
        ledger={ledger}
        completedSales={completedSales}
        creditSales={creditSales}
        config={walletConfig}
        investments={investments}
        branches={branches}
        activeBranchId={activeBranchId}
        canEdit={canEdit}
        onSaveConfig={onSaveWalletConfig}
        onAddInvestment={onAddInvestment}
        onRepayInvestment={onRepayInvestment}
        onRemoveInvestment={onRemoveInvestment}
      />
      ) : null}

      {section === "asset" ? (
        assets.length > 0 ? (
          <AssetWallet
            asset={assets[0]}
            expenses={allExpenses}
            branches={branches}
            activeBranchId={activeBranchId}
            specialPartners={specialPartners}
            canEdit={canEdit}
            onSetup={(patch) => onSetupAsset(assets[0].id, patch)}
            onLogSale={(input) => onLogAssetSale(assets[0].id, input)}
            onRemoveSale={(entryId) => onRemoveAssetSale(assets[0].id, entryId)}
            onRepayCredit={(amount, date, note) =>
              onRepayAssetCredit(assets[0].id, amount, date, note)
            }
            onMaintenance={(input) => onAssetMaintenance(assets[0].id, input)}
            onPayout={(role, amount, note) => onPayAssetShare(assets[0].id, role, amount, note)}
          />
        ) : (
          <p className="log-empty">No revenue-generating asset is configured yet.</p>
        )
      ) : null}

      {section === "overview" ? (
      <ExpenseCharts
        expenses={expenses}
        allExpenses={allExpenses}
        allSales={allSales}
        branches={branches}
        activeBranchId={activeBranchId}
        salesTotal={salesTotal}
      />
      ) : null}

      {section === "log" ? (
        <>
      <div className="asset-expense-shortcut">
        <button type="button" className="button-ghost" onClick={() => setSection("asset")}>
          🛺 Revenue-Generating Asset expense
        </button>
        <p className="field-hint">
          Credit repayments and Aboboyaa upkeep are logged in the asset wallet, where maintenance
          can only leave the ring-fenced 10% reserve.
        </p>
      </div>
      <div className="entry-grid expense-grid">
        <article className="card">
          <div className="card-head">
            <h3>{editingId ? "Edit expense" : "Log an expense"}</h3>
            <span className="card-kicker">{editingId ? "Editing" : "New record"}</span>
          </div>

          {canEdit ? (
          <form className="stack-form" onSubmit={submit}>
            <div className="field">
              <div className="field-label">
                <label htmlFor="expense-category">Item</label>
              </div>
              <select
                id="expense-category"
                className="select-input"
                value={draft.category}
                onChange={(event) => {
                  const category = event.target.value;
                  change({
                    category,
                    walletId: defaultWalletForCategory(category),
                    nutrient: category.toLowerCase().includes("nutrient"),
                  });
                }}
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
                <option value={CUSTOM}>+ Add custom category…</option>
              </select>
            </div>

            {usingCustom ? (
              <div className="field">
                <div className="field-label">
                  <label htmlFor="expense-custom">Custom category</label>
                </div>
                <input
                  id="expense-custom"
                  type="text"
                  className="text-input"
                  value={customCategory}
                  maxLength={40}
                  placeholder="e.g. Packaging tape"
                  onChange={(event) => {
                    setCustomCategory(event.target.value);
                    setSaved(false);
                  }}
                />
              </div>
            ) : null}

            <div className="field">
              <div className="field-label">
                <label htmlFor="expense-wallet">Paid from wallet</label>
              </div>
              <select
                id="expense-wallet"
                className="select-input"
                value={draft.walletId}
                onChange={(event) => change({ walletId: event.target.value as WalletId })}
              >
                {WALLETS.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name} · {walletConfig[wallet.id]}%
                  </option>
                ))}
              </select>
            </div>

            {draft.walletId === "planting" ? (
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={draft.nutrient}
                  onChange={(event) => change({ nutrient: event.target.checked })}
                />
                <span>
                  Paid from the nutrient-solution reserve
                  <span className="field-hint">
                    {walletConfig.nutrientReserve}% of this wallet is ring-fenced for nutrient
                    solution.
                  </span>
                </span>
              </label>
            ) : null}

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="expense-amount">Amount</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="expense-amount"
                  decimal
                  value={draft.amount}
                  onChange={(amount) => change({ amount })}
                  min={0}
                  max={9999999}
                  ariaLabel="Expense amount in cedis"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="expense-date">Date purchased</label>
                </div>
                <input
                  id="expense-date"
                  type="date"
                  className="date-input"
                  value={draft.datePurchased}
                  onChange={(event) => change({ datePurchased: event.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="expense-branch">Branch</label>
              </div>
              <select
                id="expense-branch"
                className="select-input"
                value={draft.branchId}
                onChange={(event) => change({ branchId: event.target.value })}
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="expense-notes">Notes / supplier</label>
              </div>
              <input
                id="expense-notes"
                type="text"
                className="text-input"
                value={draft.notes}
                maxLength={120}
                placeholder="e.g. AgroPlus Supplies, Accra"
                onChange={(event) => change({ notes: event.target.value })}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!canSave}
            >
              {editingId ? "Save changes" : "Save expense"}
            </button>

            {editingId ? (
              <button type="button" className="button-ghost" onClick={reset}>
                Cancel edit
              </button>
            ) : null}
          </form>
          ) : (
            <p className="log-empty log-empty--flush">
              Expenses and wallet assignments are managed by admin.
            </p>
          )}

          {saved ? (
            <p className="save-note">
              ✓ Expense saved — {walletName(savedWallet ?? draft.walletId)} and net profit
              updated.
            </p>
          ) : (
            <p className="field-hint">
              Saving deducts the cost from the selected wallet, which can go negative, and clears
              the form.
            </p>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Category totals</h3>
            <span className="card-kicker">{activeBranchId ? "This branch" : "All branches"}</span>
          </div>

          {categoryTotals.length === 0 ? (
            <p className="log-empty log-empty--flush">No expenses logged yet.</p>
          ) : (
            <ul className="category-list">
              {categoryTotals.map(([category, amount]) => {
                const share = percentOf(amount, spent);
                return (
                  <li key={category}>
                    <div className="category-head">
                      <span className="category-name">{category}</span>
                      <span className="category-amount">
                        {formatCurrency(amount)}
                        <span className="category-percent">{share}%</span>
                      </span>
                    </div>
                    <span className="box-stock-track">
                      <span className="box-stock-fill" style={{ width: `${share}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </div>

      </>
      ) : null}

      {section === "history" ? (
      <article className="card sales-ledger">
        <div className="card-head">
          <h3>Expense log</h3>
          <span className="card-kicker">
            {visible.length} of {expenses.length}
          </span>
        </div>

        {allExpenses.some((expense) => expense.approval === "pending") ? (
          <div className="pending-expenses">
            <h4>Staff expenses awaiting owner review</h4>
            <p className="field-hint">
              Pending costs stay out of the wallets until approved. Staff submissions up to GH₵ 50
              are auto-approved.
            </p>
            <ul>
              {allExpenses
                .filter((expense) => expense.approval === "pending")
                .map((expense) => (
                  <li key={expense.id}>
                    <span>
                      {expense.submittedBy || "Staff"} · {expense.category} ·{" "}
                      {formatCurrency(expense.amount)}
                    </span>
                    {canEdit ? (
                      <button
                        type="button"
                        className="button-ghost button-ghost--small"
                        onClick={() => onApproveExpense(expense.id)}
                      >
                        Approve
                      </button>
                    ) : null}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}

        <div className="filter-bar">
          <div className="field">
            <div className="field-label">
              <label htmlFor="expense-filter">Filter by category</label>
            </div>
            <select
              id="expense-filter"
              className="select-input"
              value={filterCategory}
              onChange={(event) => setFilterCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="expense-wallet-filter">Filter by wallet</label>
            </div>
            <select
              id="expense-wallet-filter"
              className="select-input"
              value={filterWallet}
              onChange={(event) =>
                setFilterWallet(event.target.value as "all" | WalletId)
              }
            >
              <option value="all">All wallets</option>
              {WALLETS.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label">
              <label htmlFor="expense-search">Search</label>
            </div>
            <input
              id="expense-search"
              type="search"
              className="text-input"
              value={search}
              placeholder="Item, supplier or note"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        <div className="sales-table-wrap">
          <table className="sales-table expenses-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Branch</th>
                <th scope="col">Item</th>
                <th scope="col">Wallet</th>
                <th scope="col">Notes / supplier</th>
                <th scope="col" className="num">
                  Amount
                </th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="sales-empty">
                    {expenses.length === 0
                      ? "No expenses logged for this view yet. Add the first cost to track net profit."
                      : "No expenses match this filter."}
                  </td>
                </tr>
              ) : (
                visible.map((expense) => (
                  <tr key={expense.id}>
                    <td className="sale-date">{formatPlantedDate(expense.datePurchased)}</td>
                    <td>
                      <span className="expense-branch">{branchName(branches, expense.branchId)}</span>
                    </td>
                    <td>
                      <span className="expense-category">{expense.category}</span>
                      {expense.approval === "pending" ? (
                        <span className="pending-tag">pending review</span>
                      ) : null}
                    </td>
                    <td>
                      <span className={`wallet-tag wallet-tag--${expense.walletId}`}>
                        {walletName(expense.walletId).replace(" & company building", "")}
                      </span>
                      {expense.nutrient ? <span className="paid-tag">nutrient</span> : null}
                    </td>
                    <td className="expense-notes">{expense.notes || "—"}</td>
                    <td className="num sale-total">{formatCurrency(expense.amount)}</td>
                    <td>
                      {canEdit ? (
                        <div className="table-actions">
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => startEdit(expense)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="link-button link-button--danger"
                            onClick={() => onRemoveExpense(expense.id)}
                            aria-label={`Delete ${expense.category} expense`}
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <span className="field-hint">Admin</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </article>
      ) : null}
    </section>
  );
}
