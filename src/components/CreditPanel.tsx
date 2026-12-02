import { useMemo } from "react";
import type { Crop } from "../crops";
import {
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  groupByCustomer,
  receiptLabel,
  saleTotal,
  todayIso,
  type Branch,
  type Sale,
} from "../types";

type Props = {
  sales: Sale[];
  crops: Crop[];
  branches: Branch[];
  scopeLabel: string;
  /** Hidden for modules without a customer statement document. */
  onOpenStatement?: (customerKey: string) => void;
  onOpenReceipt?: (saleId: string) => void;
  /** Column wording, so poultry can show crates instead of boxes. */
  unitLabel?: string;
  itemLabel?: string;
};

/** Whole days between a sale date (YYYY-MM-DD) and today. */
function daysSince(date: string): number {
  const day = new Date(`${date}T00:00:00`);
  const today = new Date(`${todayIso()}T00:00:00`);
  if (Number.isNaN(day.getTime()) || Number.isNaN(today.getTime())) return 0;
  return Math.max(0, Math.round((today.getTime() - day.getTime()) / 86400000));
}

function callLink(contact: string): string | null {
  const digits = contact.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : null;
}

function whatsappLink(contact: string): string | null {
  const digits = contact.replace(/\D/g, "");
  if (digits.length < 9) return null;
  const international = digits.startsWith("0")
    ? `233${digits.slice(1)}`
    : digits.startsWith("233")
      ? digits
      : digits;
  return `https://wa.me/${international}`;
}

function agingLabel(days: number): string {
  if (days >= 60) return "60+ days";
  if (days >= 30) return "30+ days";
  if (days >= 15) return "15+ days";
  return "Recent";
}

/**
 * The collection desk: every customer still owing money, what they owe, how
 * long it has been outstanding, and the contact details needed to follow up.
 */
export default function CreditPanel({
  sales,
  crops,
  branches,
  scopeLabel,
  onOpenStatement,
  onOpenReceipt,
  unitLabel = "Boxes",
  itemLabel = "Crop",
}: Props) {
  const cropNames = useMemo(() => new Map(crops.map((crop) => [crop.id, crop.name])), [crops]);
  const branchNames = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.name])),
    [branches],
  );

  const debtors = useMemo(
    () =>
      groupByCustomer(sales)
        .map((customer) => {
          const unpaid = customer.sales
            .filter((sale) => sale.creditAmount > 0.004)
            .sort(
              (a, b) =>
                a.dateSold.localeCompare(b.dateSold) ||
                a.receiptNumber - b.receiptNumber,
            );
          const oldest = unpaid[0];
          return {
            ...customer,
            unpaid,
            owed: customer.totals.totalCredit,
            oldestDate: oldest?.dateSold ?? customer.lastPurchase,
            days: oldest ? daysSince(oldest.dateSold) : 0,
          };
        })
        .filter((customer) => customer.owed > 0.004)
        .sort((a, b) => b.owed - a.owed || b.days - a.days),
    [sales],
  );

  const totalOwed = debtors.reduce((sum, debtor) => sum + debtor.owed, 0);
  const overThirty = debtors
    .filter((debtor) => debtor.days >= 30)
    .reduce((sum, debtor) => sum + debtor.owed, 0);
  const oldestDays = debtors.reduce((max, debtor) => Math.max(max, debtor.days), 0);

  return (
    <section className="panel credit-panel" aria-label="Credit and follow-up">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🧾
          </span>
          <div>
            <h2 className="panel-title">Credit &amp; follow-up</h2>
            <p className="panel-sub">
              Everyone who still owes the farm, with the phone numbers and unpaid receipts to
              collect or follow up.
            </p>
          </div>
        </div>
        <span className="chip">{scopeLabel}</span>
      </div>

      <div className="sales-summary">
        <div className="summary-stat summary-stat--credit">
          <span className="summary-label">Outstanding credit</span>
          <span className="summary-value">{formatCurrency(totalOwed)}</span>
          <span className="summary-sub">
            {formatCount(debtors.length)} {debtors.length === 1 ? "customer" : "customers"} owing
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Over 30 days</span>
          <span className="summary-value">{formatCurrency(overThirty)}</span>
          <span className="summary-sub">Older debt that needs chasing</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Oldest debt</span>
          <span className="summary-value">
            {oldestDays > 0 ? `${formatCount(oldestDays)} days` : "—"}
          </span>
          <span className="summary-sub">From the earliest unpaid receipt</span>
        </div>
      </div>

      {debtors.length === 0 ? (
        <p className="log-empty log-empty--card">
          No outstanding credit here — every sale in this scope is fully paid.
        </p>
      ) : (
        <ul className="credit-list">
          {debtors.map((debtor) => {
            const call = callLink(debtor.contact);
            const whatsapp = whatsappLink(debtor.contact);
            const branchLabels = [
              ...new Set(
                debtor.sales
                  .map((sale) => branchNames.get(sale.branchId))
                  .filter((name): name is string => Boolean(name)),
              ),
            ];
            const paid = debtor.totals.totalCash;
            return (
              <li className="credit-row" key={debtor.key}>
                <div className="credit-row-head">
                  <div className="credit-identity">
                    <span className="credit-name">
                      {formatCustomer(debtor.name, debtor.contact)}
                    </span>
                    <span className="credit-meta">
                      {formatCount(debtor.totals.count)}{" "}
                      {debtor.totals.count === 1 ? "purchase" : "purchases"} ·{" "}
                      {formatCurrency(debtor.totals.totalSales)} billed ·{" "}
                      {formatCurrency(paid)} paid · last {formatPlantedDate(debtor.lastPurchase)}
                      {branchLabels.length > 0 ? ` · ${branchLabels.join(", ")}` : ""}
                    </span>
                  </div>
                  <div className="credit-amount">
                    <span className="credit-owed">{formatCurrency(debtor.owed)}</span>
                    <span className={`credit-days ${debtor.days >= 30 ? "credit-days--late" : ""}`}>
                      {agingLabel(debtor.days)} · {formatCount(debtor.days)} days
                    </span>
                  </div>
                </div>

                <div className="credit-actions">
                  {call ? (
                    <a className="button-ghost button-ghost--small" href={call}>
                      📞 Call
                    </a>
                  ) : null}
                  {whatsapp ? (
                    <a
                      className="button-ghost button-ghost--small"
                      href={whatsapp}
                      target="_blank"
                      rel="noreferrer"
                    >
                      💬 WhatsApp
                    </a>
                  ) : null}
                  {onOpenStatement ? (
                    <button
                      type="button"
                      className="button-primary button-primary--small"
                      onClick={() => onOpenStatement(debtor.key)}
                    >
                      Statement
                    </button>
                  ) : null}
                </div>

                <details className="credit-unpaid">
                  <summary>
                    {formatCount(debtor.unpaid.length)} unpaid{" "}
                    {debtor.unpaid.length === 1 ? "receipt" : "receipts"} · oldest{" "}
                    {formatPlantedDate(debtor.oldestDate)}
                  </summary>
                  <div className="credit-unpaid-wrap">
                    <table className="credit-unpaid-table">
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Receipt</th>
                          <th scope="col">{itemLabel}</th>
                          <th scope="col" className="num">
                            {unitLabel}
                          </th>
                          <th scope="col" className="num">
                            Invoice
                          </th>
                          <th scope="col" className="num">
                            Still due
                          </th>
                          <th scope="col">Document</th>
                        </tr>
                      </thead>
                      <tbody>
                        {debtor.unpaid.map((sale) => (
                          <tr key={sale.id}>
                            <td>{formatPlantedDate(sale.dateSold)}</td>
                            <td>{receiptLabel(sale.receiptNumber)}</td>
                            <td>{cropNames.get(sale.cropId) ?? "Deleted crop"}</td>
                            <td className="num">{formatCount(sale.quantity)}</td>
                            <td className="num">{formatCurrency(saleTotal(sale))}</td>
                            <td className="num credit-due">{formatCurrency(sale.creditAmount)}</td>
                            <td>
                              {onOpenReceipt ? (
                                <button
                                  type="button"
                                  className="link-button"
                                  onClick={() => onOpenReceipt(sale.id)}
                                >
                                  Receipt
                                </button>
                              ) : (
                                receiptLabel(sale.receiptNumber)
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
