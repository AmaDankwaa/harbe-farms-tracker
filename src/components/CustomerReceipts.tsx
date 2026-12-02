import {
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  groupByCustomer,
  paymentStatusLabel,
  statementStatus,
  type Sale,
} from "../types";

type Props = {
  sales: Sale[];
  scopeLabel: string;
  onGenerate: (customerKey: string, mode: "receipt" | "proforma") => void;
};

/** Customer accounts with one-click receipt and proforma invoice documents. */
export default function CustomerReceipts({ sales, scopeLabel, onGenerate }: Props) {
  const customers = groupByCustomer(sales);

  return (
    <section className="customers" aria-label="Customer receipts">
      <div className="customers-head">
        <div>
          <p className="eyebrow">On demand</p>
          <h2 className="inventory-title">Customer receipts</h2>
          <p className="panel-sub">
            Generate a receipt for everything a customer bought, or a proforma invoice when they
            ask for a quotation before paying.
          </p>
        </div>
        <span className="customers-scope">{scopeLabel}</span>
      </div>

      {customers.length === 0 ? (
        <p className="log-empty log-empty--card">
          No customers yet. Save a sale with a customer name and their receipt appears here.
        </p>
      ) : (
        <ul className="customer-list">
          {customers.map((customer) => {
            const status = statementStatus(customer.totals);
            return (
              <li className="customer-row" key={customer.key}>
                <div className="customer-identity">
                  <span className="customer-name">
                    {formatCustomer(customer.name, customer.contact)}
                  </span>
                  <span className="customer-meta">
                    {formatCount(customer.totals.count)}{" "}
                    {customer.totals.count === 1 ? "purchase" : "purchases"} · last{" "}
                    {formatPlantedDate(customer.lastPurchase)}
                  </span>
                </div>
                <div className="customer-figures">
                  <span className="customer-total">{formatCurrency(customer.totals.totalSales)}</span>
                  <span className={`pay-pill pay-pill--${status}`}>{paymentStatusLabel(status)}</span>
                </div>
                <span className="customer-credit">
                  {customer.totals.totalCredit > 0
                    ? `${formatCurrency(customer.totals.totalCredit)} credit due`
                    : "Fully paid"}
                </span>
                <div className="customer-actions">
                  <button
                    type="button"
                    className="button-primary button-primary--small"
                    onClick={() => onGenerate(customer.key, "receipt")}
                  >
                    Receipt
                  </button>
                  <button
                    type="button"
                    className="button-ghost button-ghost--small"
                    onClick={() => onGenerate(customer.key, "proforma")}
                  >
                    Proforma
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
