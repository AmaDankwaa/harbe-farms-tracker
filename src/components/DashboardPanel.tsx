import { useMemo } from "react";
import {
  branchName,
  formatCurrency,
  groupByCustomer,
  percentOf,
  round2,
  saleTotal,
  totalExpenses,
  WALLETS,
  type Branch,
  type Expense,
  type Sale,
  type WalletLedgerEntry,
} from "../types";
import type { Crop as CropType } from "../crops";

type Props = {
  crops: CropType[];
  sales: Sale[];
  expenses: Expense[];
  branches: Branch[];
  activeBranchId: string | null;
  ledger: WalletLedgerEntry[];
};

type MonthRow = {
  key: string;
  label: string;
  title: string;
  revenue: number;
  expenses: number;
};

type BranchRow = {
  id: string;
  name: string;
  revenue: number;
  expenses: number;
  profit: number;
  margin: number | null;
  boxes: number;
  invoices: number;
};

const BRANCH_COLORS = ["#2c6a3d", "#c08a3e", "#4f7fa8", "#8a5fa8", "#b4552f", "#4c8f58"];

/** Short money label that fits above a chart column. */
function compact(value: number): string {
  const safe = Math.abs(value);
  if (safe >= 1000000) return `₵${(value / 1000000).toFixed(1)}m`;
  if (safe >= 1000) return `₵${(value / 1000).toFixed(1)}k`;
  return `₵${Math.round(value)}`;
}

/** Per-branch money chips shown under an aggregate figure. */
function BranchChips({ rows }: { rows: { name: string; value: number }[] }) {
  if (rows.length === 0) return null;
  return (
    <span className="branch-chips">
      {rows.map((row) => (
        <span className="branch-chip" key={row.name}>
          <span className="branch-chip-name">{row.name}</span>
          {formatCurrency(row.value)}
        </span>
      ))}
    </span>
  );
}

function lastSixMonths(sales: Sale[], expenses: Expense[]): MonthRow[] {
  const now = new Date();
  const rows: MonthRow[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    rows.push({
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleDateString(undefined, { month: "short" }),
      title: date.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
      revenue: 0,
      expenses: 0,
    });
  }
  const index = new Map(rows.map((row) => [row.key, row]));
  for (const sale of sales) {
    const row = index.get(sale.dateSold.slice(0, 7));
    if (row) row.revenue = round2(row.revenue + saleTotal(sale));
  }
  for (const expense of expenses) {
    const row = index.get(expense.datePurchased.slice(0, 7));
    if (row) row.expenses = round2(row.expenses + expense.amount);
  }
  return rows;
}

/**
 * Company dashboard: income against costs over time, performance of every
 * branch, crop contribution, customer concentration and where wallet money goes.
 */
export default function DashboardPanel({
  crops,
  sales,
  expenses,
  branches,
  activeBranchId,
  ledger,
}: Props) {
  const scopedSales = useMemo(
    () => (activeBranchId ? sales.filter((sale) => sale.branchId === activeBranchId) : sales),
    [activeBranchId, sales],
  );
  const scopedExpenses = useMemo(
    () =>
      activeBranchId
        ? expenses.filter((expense) => expense.branchId === activeBranchId)
        : expenses,
    [activeBranchId, expenses],
  );

  const revenue = round2(scopedSales.reduce((sum, sale) => sum + saleTotal(sale), 0));
  const spend = totalExpenses(scopedExpenses);
  const profit = round2(revenue - spend);
  const margin = revenue > 0 ? percentOf(profit, revenue) : null;
  const boxes = scopedSales.reduce((sum, sale) => sum + sale.quantity, 0);
  const cash = round2(scopedSales.reduce((sum, sale) => sum + sale.cashAmount, 0));
  const credit = round2(scopedSales.reduce((sum, sale) => sum + sale.creditAmount, 0));

  const months = useMemo(() => lastSixMonths(scopedSales, scopedExpenses), [
    scopedSales,
    scopedExpenses,
  ]);
  const maxMonth = Math.max(
    ...months.flatMap((row) => [row.revenue, row.expenses]),
    0,
  );

  const branchRows: BranchRow[] = useMemo(
    () =>
      branches
        .map((branch) => {
          const branchSales = sales.filter((sale) => sale.branchId === branch.id);
          const branchExpenses = expenses.filter((expense) => expense.branchId === branch.id);
          const branchRevenue = round2(
            branchSales.reduce((sum, sale) => sum + saleTotal(sale), 0),
          );
          const branchSpend = totalExpenses(branchExpenses);
          return {
            id: branch.id,
            name: branch.name,
            revenue: branchRevenue,
            expenses: branchSpend,
            profit: round2(branchRevenue - branchSpend),
            margin: branchRevenue > 0 ? percentOf(branchRevenue - branchSpend, branchRevenue) : null,
            boxes: branchSales.reduce((sum, sale) => sum + sale.quantity, 0),
            invoices: branchSales.length,
          };
        })
        .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name)),
    [branches, sales, expenses],
  );

  const companyRevenue = round2(branchRows.reduce((sum, row) => sum + row.revenue, 0));
  const companyExpenses = round2(branchRows.reduce((sum, row) => sum + row.expenses, 0));
  const branchMax = Math.max(...branchRows.flatMap((row) => [row.revenue, row.expenses]), 0);

  /** Branch detail only makes sense while no single branch is selected. */
  const multiBranch = !activeBranchId && branches.length > 1;

  const windowRevenue = round2(months.reduce((sum, row) => sum + row.revenue, 0));
  const windowExpenses = round2(months.reduce((sum, row) => sum + row.expenses, 0));

  /** Income and costs per branch across the same six months as the chart. */
  const windowBranchRows = useMemo(() => {
    if (!multiBranch) return [];
    return branches
      .map((branch) => {
        const branchMonths = lastSixMonths(
          sales.filter((sale) => sale.branchId === branch.id),
          expenses.filter((expense) => expense.branchId === branch.id),
        );
        const branchRevenue = round2(branchMonths.reduce((sum, row) => sum + row.revenue, 0));
        const branchSpend = round2(branchMonths.reduce((sum, row) => sum + row.expenses, 0));
        return {
          id: branch.id,
          name: branch.name,
          revenue: branchRevenue,
          expenses: branchSpend,
          net: round2(branchRevenue - branchSpend),
        };
      })
      .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
  }, [branches, expenses, multiBranch, sales]);

  const cashBranchRows = useMemo(() => {
    if (!multiBranch) return [];
    return branches
      .map((branch) => {
        const branchSales = sales.filter((sale) => sale.branchId === branch.id);
        return {
          id: branch.id,
          name: branch.name,
          cash: round2(branchSales.reduce((sum, sale) => sum + sale.cashAmount, 0)),
          credit: round2(branchSales.reduce((sum, sale) => sum + sale.creditAmount, 0)),
        };
      })
      .sort((a, b) => b.cash + b.credit - (a.cash + a.credit) || a.name.localeCompare(b.name));
  }, [branches, multiBranch, sales]);

  /** Direct expenses logged against each wallet, split by branch. */
  const walletBranchRows = useMemo(() => {
    const map = new Map<string, { name: string; total: number }[]>();
    if (!multiBranch) return map;
    for (const wallet of WALLETS) {
      map.set(
        wallet.id,
        branches
          .map((branch) => ({
            name: branch.name,
            total: round2(
              expenses
                .filter((expense) => expense.branchId === branch.id && expense.walletId === wallet.id)
                .reduce((sum, expense) => sum + expense.amount, 0),
            ),
          }))
          .filter((row) => row.total > 0)
          .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
      );
    }
    return map;
  }, [branches, expenses, multiBranch]);

  const cropRows = useMemo(
    () =>
      crops
        .map((crop) => {
          const cropSales = scopedSales.filter((sale) => sale.cropId === crop.id);
          return {
            id: crop.id,
            name: crop.name,
            emoji: crop.emoji,
            revenue: round2(cropSales.reduce((sum, sale) => sum + saleTotal(sale), 0)),
            boxes: cropSales.reduce((sum, sale) => sum + sale.quantity, 0),
            invoices: cropSales.length,
            branches: multiBranch
              ? branches
                  .map((branch) => ({
                    name: branch.name,
                    value: round2(
                      cropSales
                        .filter((sale) => sale.branchId === branch.id)
                        .reduce((sum, sale) => sum + saleTotal(sale), 0),
                    ),
                  }))
                  .filter((row) => row.value > 0)
                  .sort((a, b) => b.value - a.value)
              : [],
          };
        })
        .filter((row) => row.invoices > 0)
        .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name)),
    [branches, crops, multiBranch, scopedSales],
  );
  const cropMax = Math.max(...cropRows.map((row) => row.revenue), 0);

  const customers = useMemo(() => groupByCustomer(scopedSales).slice(0, 5), [scopedSales]);
  const customerMax = customers[0]?.totals.totalSales ?? 0;

  const walletRows = ledger.map((wallet) => ({ ...wallet }));
  const walletMax = Math.max(...walletRows.map((wallet) => wallet.funded), 0);
  const paidShare = revenue > 0 ? percentOf(cash, revenue) : 0;

  const currentLabel = activeBranchId ? branchName(branches, activeBranchId) : "All branches";

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            📊
          </span>
          <div>
            <h2 className="panel-title">Dashboard</h2>
            <p className="panel-sub">Income against costs, branch performance and analysis</p>
          </div>
        </div>
        <span className="chip">{currentLabel}</span>
      </div>

      <div className="dashboard-kpis">
        <div className="kpi kpi--income">
          <span className="kpi-label">Revenue</span>
          <span className="kpi-value">{formatCurrency(revenue)}</span>
          <span className="kpi-sub">
            {scopedSales.length} {scopedSales.length === 1 ? "invoice" : "invoices"} · {boxes}{" "}
            boxes sold
          </span>
        </div>
        <div className="kpi kpi--cost">
          <span className="kpi-label">Expenses</span>
          <span className="kpi-value">{formatCurrency(spend)}</span>
          <span className="kpi-sub">
            {revenue > 0 ? `${percentOf(spend, revenue)}% of revenue` : "No revenue logged yet"}
          </span>
        </div>
        <div className={`kpi ${profit < 0 ? "kpi--loss" : "kpi--profit"}`}>
          <span className="kpi-label">Net profit</span>
          <span className="kpi-value">{formatCurrency(profit)}</span>
          <span className="kpi-sub">
            {margin === null ? "Revenue − expenses" : `${margin}% profit margin`}
          </span>
        </div>
        <div className="kpi kpi--credit">
          <span className="kpi-label">Outstanding credit</span>
          <span className="kpi-value">{formatCurrency(credit)}</span>
          <span className="kpi-sub">
            {cash > 0 ? `${paidShare}% of revenue received` : "Nothing received yet"}
          </span>
        </div>
      </div>

      <div className="dash-grid">
        <article className="card dash-card dash-card--wide">
          <div className="card-head">
            <h3>Income vs expenses</h3>
            <span className="dash-legend">
              <span className="legend-dot legend-dot--revenue" /> Income
              <span className="legend-dot legend-dot--expense" /> Expenses
            </span>
          </div>

          {maxMonth <= 0 ? (
            <p className="log-empty log-empty--flush">
              Log sales and expenses to compare income with costs.
            </p>
          ) : (
            <>
              <div className="duo-chart" role="img" aria-label="Monthly income and expenses">
                {months.map((row) => {
                  const net = round2(row.revenue - row.expenses);
                  return (
                    <div className="duo-column" key={row.key}>
                      <div className="duo-bars" title={`${row.title}: ${formatCurrency(row.revenue)} in, ${formatCurrency(row.expenses)} out`}>
                        <span
                          className="duo-bar duo-bar--revenue"
                          style={{
                            height: `${Math.max(row.revenue > 0 ? 3 : 0, (row.revenue / maxMonth) * 100)}%`,
                          }}
                        >
                          {row.revenue > 0 ? (
                            <span className="duo-bar-value">{compact(row.revenue)}</span>
                          ) : null}
                        </span>
                        <span
                          className="duo-bar duo-bar--expense"
                          style={{
                            height: `${Math.max(row.expenses > 0 ? 3 : 0, (row.expenses / maxMonth) * 100)}%`,
                          }}
                        >
                          {row.expenses > 0 ? (
                            <span className="duo-bar-value">{compact(row.expenses)}</span>
                          ) : null}
                        </span>
                      </div>
                      <span className="duo-label">{row.label}</span>
                      <span className={`duo-net ${net < 0 ? "duo-net--loss" : ""}`}>
                        {net === 0 ? "—" : `${net > 0 ? "+" : "−"}${compact(Math.abs(net))}`}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="dash-note">
                Net under each month is income minus expenses. Months with no entries stay flat.
              </p>
            </>
          )}

          {multiBranch ? (
            <div className="branch-split">
              <h4 className="branch-split-title">Branch performance · last 6 months</h4>
              <table className="branch-table">
                <thead>
                  <tr>
                    <th scope="col">Branch</th>
                    <th scope="col">Income</th>
                    <th scope="col">Expenses</th>
                    <th scope="col">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {windowBranchRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td>{formatCurrency(row.revenue)}</td>
                      <td>{formatCurrency(row.expenses)}</td>
                      <td className={row.net < 0 ? "branch-table-loss" : ""}>
                        {formatCurrency(row.net)}
                      </td>
                    </tr>
                  ))}
                  <tr className="branch-table-total">
                    <td>All branches</td>
                    <td>{formatCurrency(windowRevenue)}</td>
                    <td>{formatCurrency(windowExpenses)}</td>
                    <td
                      className={
                        windowRevenue - windowExpenses < 0 ? "branch-table-loss" : ""
                      }
                    >
                      {formatCurrency(round2(windowRevenue - windowExpenses))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </article>

        <article className="card dash-card">
          <div className="card-head">
            <h3>Cash vs credit</h3>
            <span className="card-kicker">Share of revenue</span>
          </div>

          {revenue <= 0 ? (
            <p className="log-empty log-empty--flush">No sales logged yet.</p>
          ) : (
            <div className="cost-split">
              <div
                className="cost-donut"
                style={{
                  background: `conic-gradient(#2c6a3d 0 ${paidShare}%, #c2604f ${paidShare}% 100%)`,
                }}
                role="img"
                aria-label={`${paidShare}% of revenue received in cash`}
              >
                <div className="cost-donut-hole">
                  <span>{paidShare}%</span>
                  <small>cash</small>
                </div>
              </div>
              <ul className="cost-legend">
                <li>
                  <span className="legend-dot legend-dot--revenue" />
                  <span className="legend-label">Cash received</span>
                  <span className="legend-value">{formatCurrency(cash)}</span>
                </li>
                <li>
                  <span className="legend-dot legend-dot--expense" />
                  <span className="legend-label">On credit</span>
                  <span className="legend-value">{formatCurrency(credit)}</span>
                </li>
                <li>
                  <span className="legend-dot legend-dot--neutral" />
                  <span className="legend-label">Invoiced total</span>
                  <span className="legend-value">{formatCurrency(revenue)}</span>
                </li>
              </ul>
            </div>
          )}

          {multiBranch ? (
            <div className="branch-split">
              <h4 className="branch-split-title">Cash and credit by branch</h4>
              <table className="branch-table">
                <thead>
                  <tr>
                    <th scope="col">Branch</th>
                    <th scope="col">Cash</th>
                    <th scope="col">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {cashBranchRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td>{formatCurrency(row.cash)}</td>
                      <td className={row.credit > 0 ? "branch-table-loss" : ""}>
                        {formatCurrency(row.credit)}
                      </td>
                    </tr>
                  ))}
                  <tr className="branch-table-total">
                    <td>All branches</td>
                    <td>{formatCurrency(cash)}</td>
                    <td className={credit > 0 ? "branch-table-loss" : ""}>
                      {formatCurrency(credit)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </article>

        <article className="card dash-card dash-card--wide">
          <div className="card-head">
            <h3>Branch comparison</h3>
            <span className="card-kicker">All branches · {branches.length}</span>
          </div>

          {branchRows.length === 0 || branchMax <= 0 ? (
            <p className="log-empty log-empty--flush">
              Log sales or expenses to compare branches.
            </p>
          ) : (
            <ul className="branch-rows">
              {branchRows.map((row) => (
                <li
                  key={row.id}
                  className={row.id === activeBranchId ? "branch-row branch-row--active" : "branch-row"}
                >
                  <div className="branch-row-head">
                    <span className="branch-row-name">
                      {row.name}
                      {row.id === activeBranchId ? (
                        <span className="branch-current-tag">current</span>
                      ) : null}
                    </span>
                    <span className={`branch-row-profit ${row.profit < 0 ? "branch-row-profit--loss" : ""}`}>
                      {formatCurrency(row.profit)}
                      {row.margin !== null ? <span className="branch-row-margin">{row.margin}% margin</span> : null}
                    </span>
                  </div>
                  <div className="branch-row-bars">
                    <span className="branch-bar-track">
                      <span
                        className="branch-bar branch-bar--revenue"
                        style={{ width: `${(row.revenue / branchMax) * 100}%` }}
                        title={`Income ${formatCurrency(row.revenue)}`}
                      />
                    </span>
                    <span className="branch-bar-track">
                      <span
                        className="branch-bar branch-bar--expense"
                        style={{ width: `${(row.expenses / branchMax) * 100}%` }}
                        title={`Expenses ${formatCurrency(row.expenses)}`}
                      />
                    </span>
                  </div>
                  <span className="branch-row-sub">
                    {formatCurrency(row.revenue)} income · {formatCurrency(row.expenses)} expenses ·{" "}
                    {row.boxes} boxes · {row.invoices} invoices ({percentOf(row.revenue, companyRevenue)}%
                    of company income)
                  </span>
                </li>
              ))}
              <li className="branch-row branch-row--total">
                <div className="branch-row-head">
                  <span className="branch-row-name">All branches</span>
                  <span
                    className={`branch-row-profit ${companyRevenue - companyExpenses < 0 ? "branch-row-profit--loss" : ""}`}
                  >
                    {formatCurrency(round2(companyRevenue - companyExpenses))}
                    {companyRevenue > 0 ? (
                      <span className="branch-row-margin">
                        {percentOf(companyRevenue - companyExpenses, companyRevenue)}% margin
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="branch-row-bars">
                  <span className="branch-bar-track">
                    <span
                      className="branch-bar branch-bar--revenue"
                      style={{
                        width: `${branchMax > 0 ? Math.min(100, (companyRevenue / branchMax) * 100) : 0}%`,
                      }}
                      title={`Income ${formatCurrency(companyRevenue)}`}
                    />
                  </span>
                  <span className="branch-bar-track">
                    <span
                      className="branch-bar branch-bar--expense"
                      style={{
                        width: `${branchMax > 0 ? Math.min(100, (companyExpenses / branchMax) * 100) : 0}%`,
                      }}
                      title={`Expenses ${formatCurrency(companyExpenses)}`}
                    />
                  </span>
                </div>
                <span className="branch-row-sub">
                  {formatCurrency(companyRevenue)} income · {formatCurrency(companyExpenses)} expenses ·{" "}
                  {branchRows.reduce((sum, row) => sum + row.boxes, 0)} boxes ·{" "}
                  {branchRows.reduce((sum, row) => sum + row.invoices, 0)} invoices
                </span>
              </li>
            </ul>
          )}
        </article>

        <article className="card dash-card">
          <div className="card-head">
            <h3>Income share by branch</h3>
            <span className="card-kicker">Company revenue</span>
          </div>

          {companyRevenue <= 0 ? (
            <p className="log-empty log-empty--flush">No branch income logged yet.</p>
          ) : (
            <>
              <div className="stack-bar" role="img" aria-label="How company income is split between branches">
                {branchRows
                  .filter((row) => row.revenue > 0)
                  .map((row, index) => (
                    <span
                      key={row.id}
                      className="stack-seg"
                      style={{
                        width: `${(row.revenue / companyRevenue) * 100}%`,
                        background: BRANCH_COLORS[index % BRANCH_COLORS.length],
                      }}
                      title={`${row.name}: ${formatCurrency(row.revenue)}`}
                    />
                  ))}
              </div>
              <ul className="dash-key">
                {branchRows.map((row, index) => (
                  <li key={row.id}>
                    <span
                      className="dash-key-dot"
                      style={{ background: BRANCH_COLORS[index % BRANCH_COLORS.length] }}
                    />
                    <span className="dash-key-label">{row.name}</span>
                    <span className="dash-key-value">
                      {formatCurrency(row.revenue)}
                      <span className="expense-bar-share">
                        {percentOf(row.revenue, companyRevenue)}%
                      </span>
                    </span>
                  </li>
                ))}
                <li className="dash-key-total">
                  <span className="dash-key-label">All branches</span>
                  <span className="dash-key-value">
                    {formatCurrency(companyRevenue)}
                    <span className="expense-bar-share">100%</span>
                  </span>
                </li>
              </ul>
            </>
          )}
        </article>

        <article className="card dash-card">
          <div className="card-head">
            <h3>Crop contribution</h3>
            <span className="card-kicker">Revenue by crop</span>
          </div>

          {cropRows.length === 0 ? (
            <p className="log-empty log-empty--flush">Log sales to see which crops earn most.</p>
          ) : (
            <ul className="expense-bars">
              {cropRows.map((row) => (
                <li key={row.id}>
                  <div className="expense-bar-head">
                    <span className="expense-bar-label">
                      <span aria-hidden="true">{row.emoji}</span> {row.name}
                    </span>
                    <span className="expense-bar-value">
                      {formatCurrency(row.revenue)}
                      <span className="expense-bar-share">
                        {percentOf(row.revenue, revenue)}%
                      </span>
                    </span>
                  </div>
                  <span className="expense-bar-track">
                    <span
                      className="expense-bar-fill"
                      style={{
                        width: `${cropMax > 0 ? (row.revenue / cropMax) * 100 : 0}%`,
                        background: "linear-gradient(90deg, #7fb07f, #2c6a3d)",
                      }}
                    />
                  </span>
                  <span className="expense-bar-sub">
                    {row.boxes} boxes · {row.invoices} invoices
                  </span>
                  <BranchChips rows={row.branches} />
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card dash-card">
          <div className="card-head">
            <h3>Top customers</h3>
            <span className="card-kicker">By revenue</span>
          </div>

          {customers.length === 0 ? (
            <p className="log-empty log-empty--flush">No customers yet.</p>
          ) : (
            <ul className="expense-bars">
              {customers.map((customer) => (
                <li key={customer.key}>
                  <div className="expense-bar-head">
                    <span className="expense-bar-label">{customer.name}</span>
                    <span className="expense-bar-value">
                      {formatCurrency(customer.totals.totalSales)}
                      <span className="expense-bar-share">
                        {percentOf(customer.totals.totalSales, revenue)}%
                      </span>
                    </span>
                  </div>
                  <span className="expense-bar-track">
                    <span
                      className="expense-bar-fill"
                      style={{
                        width: `${customerMax > 0 ? (customer.totals.totalSales / customerMax) * 100 : 0}%`,
                        background: "linear-gradient(90deg, #d9b06a, #b4552f)",
                      }}
                    />
                  </span>
                  <span className="expense-bar-sub">
                    {customer.totals.count} {customer.totals.count === 1 ? "invoice" : "invoices"}
                    {customer.totals.totalCredit > 0
                      ? ` · ${formatCurrency(customer.totals.totalCredit)} on credit`
                      : " · fully paid"}
                  </span>
                  {multiBranch ? (
                    <BranchChips
                      rows={branches
                        .map((branch) => ({
                          name: branch.name,
                          value: round2(
                            customer.sales
                              .filter((sale) => sale.branchId === branch.id)
                              .reduce((sum, sale) => sum + saleTotal(sale), 0),
                          ),
                        }))
                        .filter((row) => row.value > 0)
                        .sort((a, b) => b.value - a.value)}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card dash-card dash-card--wide">
          <div className="card-head">
            <h3>Where the money goes</h3>
            <span className="card-kicker">Three virtual wallets</span>
          </div>

          {walletMax <= 0 ? (
            <p className="log-empty log-empty--flush">
              Completed sales fund the wallets — no wallet funding yet.
            </p>
          ) : (
            <ul className="expense-bars wallet-analysis">
              {walletRows.map((wallet) => (
                <li key={wallet.id}>
                  <div className="expense-bar-head">
                    <span className="expense-bar-label">
                      {wallet.name} <span className="dash-muted">{wallet.percent}%</span>
                    </span>
                    <span className="expense-bar-value">
                      {formatCurrency(wallet.balance)}
                      <span
                        className={`expense-bar-share ${wallet.balance < 0 ? "expense-bar-share--negative" : ""}`}
                      >
                        {wallet.balance < 0 ? "negative" : "left"}
                      </span>
                    </span>
                  </div>
                  <span className="expense-bar-track">
                    <span
                      className="expense-bar-fill"
                      style={{
                        width: `${(wallet.funded / Math.max(walletMax, 1)) * 100}%`,
                        background: "linear-gradient(90deg, #cfe0c6, #9cc39a)",
                      }}
                    />
                  </span>
                  <span className="expense-bar-track expense-bar-track--spent">
                    <span
                      className="expense-bar-fill"
                      style={{ width: `${(wallet.spent / Math.max(walletMax, 1)) * 100}%` }}
                    />
                  </span>
                  <span className="expense-bar-sub">
                    {formatCurrency(wallet.funded)} funded · {formatCurrency(wallet.spent)} spent
                    {wallet.id === "planting"
                      ? ` · nutrient reserve ${formatCurrency(wallet.nutrientRemaining)} left`
                      : ""}
                  </span>
                  <BranchChips
                    rows={(walletBranchRows.get(wallet.id) ?? []).map((row) => ({
                      name: row.name,
                      value: row.total,
                    }))}
                  />
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}

