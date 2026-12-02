import {
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  groupFishSalesByCustomer,
  type FishDivision,
  type FishSale,
} from "../types";

type Props = {
  sales: FishSale[];
  division: FishDivision;
  onGenerate: (customerKey: string) => void;
};

/**
 * Client receipts for one fish arm: every buyer who took fingerlings from the
 * hatchery or table fish from the grow-out ponds gets one document covering
 * all their purchases.
 */
export default function FishClientReceipts({ sales, division, onGenerate }: Props) {
  const customers = groupFishSalesByCustomer(sales);
  const scopeLabel = division === "hatchery" ? "Hatchery buyers" : "Grow-out buyers";

  return (
    <section className="customers" aria-label="Fish client receipts">
      <div className="customers-head">
        <div>
          <p className="eyebrow">On demand</p>
          <h2 className="inventory-title">Client receipts</h2>
          <p className="panel-sub">
            Generate a receipt for everything a client bought from the{" "}
            {division === "hatchery" ? "hatchery" : "grow-out ponds"}.
          </p>
        </div>
        <span className="customers-scope">{scopeLabel}</span>
      </div>

      {customers.length === 0 ? (
        <p className="log-empty log-empty--card">
          No buyers yet. Record a sale in the Sales section and their client receipt appears here.
        </p>
      ) : (
        <ul className="customer-list">
          {customers.map((customer) => (
            <li className="customer-row" key={customer.key}>
              <div className="customer-identity">
                <span className="customer-name">
                  {formatCustomer(customer.name, customer.contact)}
                </span>
                <span className="customer-meta">
                  {formatCount(customer.sales.length)}{" "}
                  {customer.sales.length === 1 ? "purchase" : "purchases"} · last{" "}
                  {formatPlantedDate(customer.lastPurchase)}
                </span>
              </div>
              <div className="customer-figures">
                <span className="customer-total">{formatCurrency(customer.total)}</span>
              </div>
              <span className="customer-credit">
                {customer.credit > 0
                  ? `${formatCurrency(customer.credit)} credit due`
                  : "Fully paid"}
              </span>
              <div className="customer-actions">
                <button
                  type="button"
                  className="button-primary button-primary--small"
                  onClick={() => onGenerate(customer.key)}
                >
                  Receipt
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
