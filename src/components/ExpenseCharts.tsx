import {
  expensesByBranch,
  expensesByCategory,
  formatCurrency,
  percentOf,
  round2,
  type Branch,
  type Expense,
  type Sale,
} from "../types";

type Props = {
  expenses: Expense[];
  allExpenses: Expense[];
  allSales: Sale[];
  branches: Branch[];
  activeBranchId: string | null;
  salesTotal: number;
};

type MonthBucket = { key: string; label: string; amount: number };

function monthBuckets(expenses: Expense[]): MonthBucket[] {
  const now = new Date();
  const buckets: MonthBucket[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      key,
      label: date.toLocaleDateString(undefined, { month: "short" }),
      amount: 0,
    });
  }
  const index = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const expense of expenses) {
    const bucket = index.get(expense.datePurchased.slice(0, 7));
    if (bucket) bucket.amount = round2(bucket.amount + expense.amount);
  }
  return buckets;
}

/**
 * Visual breakdown of operating costs: category, month, branch and the
 * share of sales that goes to expenses.
 */
export default function ExpenseCharts({
  expenses,
  allExpenses,
  allSales,
  branches,
  activeBranchId,
  salesTotal,
}: Props) {
  const spent = round2(expenses.reduce((total, expense) => total + expense.amount, 0));
  const categories = expensesByCategory(expenses);
  const monthRows = monthBuckets(expenses);
  const maxCategory = categories[0]?.total ?? 0;
  const maxMonth = Math.max(...monthRows.map((row) => row.amount), 0);

  const lastMonth = monthRows[monthRows.length - 1]?.amount ?? 0;
  const previousMonth = monthRows[monthRows.length - 2]?.amount ?? 0;
  const monthChange =
    previousMonth > 0 ? Math.round(((lastMonth - previousMonth) / previousMonth) * 100) : null;

  const branchRows = expensesByBranch(allExpenses, branches);
  const branchSpend = round2(branchRows.reduce((total, row) => total + row.total, 0));
  const showBranches = branches.length > 1;
  const branchSales = new Map<string, number>();
  for (const sale of allSales) {
    const total = sale.branchId ? branchSales.get(sale.branchId) ?? 0 : 0;
    if (sale.branchId) {
      const revenue = saleSubtotalValue(sale);
      branchSales.set(sale.branchId, round2(total + revenue));
    }
  }

  const profit = round2(salesTotal - spent);
  const expenseShare = Math.min(100, percentOf(spent, salesTotal));
  const profitShare = salesTotal > 0 ? Math.max(0, 100 - expenseShare) : 0;

  return (
    <div className="expense-charts">
      <article className="card expense-chart-card">
        <div className="card-head">
          <h3>Spend by category</h3>
          <span className="card-kicker">% of expenses</span>
        </div>

        {categories.length === 0 ? (
          <p className="log-empty log-empty--flush">No expenses logged yet.</p>
        ) : (
          <ul className="expense-bars">
            {categories.map((row) => {
              const share = percentOf(row.total, spent);
              const width = maxCategory > 0 ? (row.total / maxCategory) * 100 : 0;
              return (
                <li key={row.category}>
                  <div className="expense-bar-head">
                    <span className="expense-bar-label">{row.category}</span>
                    <span className="expense-bar-value">
                      {formatCurrency(row.total)}
                      <span className="expense-bar-share">{share}%</span>
                    </span>
                  </div>
                  <span className="expense-bar-track">
                    <span className="expense-bar-fill" style={{ width: `${width}%` }} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </article>

      <article className="card expense-chart-card">
        <div className="card-head">
          <h3>Monthly spend</h3>
          <span className={`card-kicker ${monthChange !== null && monthChange > 0 ? "kicker-rise" : ""}`}>
            {monthChange === null
              ? "Last 6 months"
              : `${monthChange >= 0 ? "+" : ""}${monthChange}% vs last month`}
          </span>
        </div>

        {spent === 0 ? (
          <p className="log-empty log-empty--flush">No expenses logged yet.</p>
        ) : (
          <div className="column-chart" role="img" aria-label="Expenses in each of the last six months">
            {monthRows.map((row, index) => {
              const height = maxMonth > 0 ? (row.amount / maxMonth) * 100 : 0;
              const isCurrent = index === monthRows.length - 1;
              return (
                <div key={row.key} className={`column ${isCurrent ? "column--current" : ""}`}>
                  <span className="column-value">
                    {row.amount > 0 ? formatCurrency(row.amount) : "—"}
                  </span>
                  <span className="column-track">
                    <span
                      className="column-fill"
                      style={{ height: `${Math.max(row.amount > 0 ? 4 : 0, height)}%` }}
                    />
                  </span>
                  <span className="column-label">{row.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </article>

      {showBranches ? (
        <article className="card expense-chart-card">
          <div className="card-head">
            <h3>Branch comparison</h3>
            <span className="card-kicker">% of company spend</span>
          </div>

          <ul className="expense-bars">
            {branchRows.map((row) => {
              const share = percentOf(row.total, branchSpend);
              const width = branchSpend > 0 ? (row.total / branchSpend) * 100 : 0;
              const revenue = branchSales.get(row.branchId) ?? 0;
              const margin = revenue > 0 ? percentOf(revenue - row.total, revenue) : null;
              return (
                <li
                  key={row.branchId}
                  className={row.branchId === activeBranchId ? "expense-bar--active" : ""}
                >
                  <div className="expense-bar-head">
                    <span className="expense-bar-label">
                      {row.name}
                      {row.branchId === activeBranchId ? (
                        <span className="branch-current-tag">current</span>
                      ) : null}
                    </span>
                    <span className="expense-bar-value">
                      {formatCurrency(row.total)}
                      <span className="expense-bar-share">{share}%</span>
                    </span>
                  </div>
                  <span className="expense-bar-track">
                    <span className="expense-bar-fill" style={{ width: `${width}%` }} />
                  </span>
                  <span className="expense-bar-sub">
                    {revenue > 0
                      ? `${formatCurrency(revenue)} sales · ${margin ?? 0}% margin`
                      : "No branch sales logged"}
                  </span>
                </li>
              );
            })}
          </ul>
        </article>
      ) : null}

      <article className="card expense-chart-card">
        <div className="card-head">
          <h3>Sales vs costs</h3>
          <span className="card-kicker">Share of revenue</span>
        </div>

        {salesTotal <= 0 ? (
          <p className="log-empty log-empty--flush">
            Log sales to see what share of revenue your costs take up.
          </p>
        ) : (
          <div className="cost-split">
            <div
              className="cost-donut"
              style={{
                background: `conic-gradient(#c2604f 0 ${expenseShare}%, #2c6a3d ${expenseShare}% 100%)`,
              }}
              role="img"
              aria-label={`Expenses are ${expenseShare}% of sales`}
            >
              <div className="cost-donut-hole">
                <span>{expenseShare}%</span>
                <small>expenses</small>
              </div>
            </div>
            <ul className="cost-legend">
              <li>
                <span className="legend-dot legend-dot--cost" />
                <span className="legend-label">Total expenses</span>
                <span className="legend-value">
                  {formatCurrency(spent)}
                  <span className="legend-share">{expenseShare}%</span>
                </span>
              </li>
              <li>
                <span className="legend-dot legend-dot--profit" />
                <span className="legend-label">Net profit</span>
                <span className="legend-value">
                  {formatCurrency(profit)}
                  <span className="legend-share">{profitShare}%</span>
                </span>
              </li>
              <li>
                <span className="legend-dot legend-dot--sales" />
                <span className="legend-label">Total sales</span>
                <span className="legend-value">{formatCurrency(salesTotal)}</span>
              </li>
            </ul>
          </div>
        )}
      </article>
    </div>
  );
}

/** Box subtotal before discount/VAT — the revenue a branch generated. */
function saleSubtotalValue(sale: Sale): number {
  return round2(Math.max(0, sale.quantity) * Math.max(0, sale.unitPrice));
}
