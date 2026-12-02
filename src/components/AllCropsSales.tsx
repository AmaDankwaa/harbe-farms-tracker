import type { Crop } from "../crops";
import {
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  paymentStatus,
  paymentStatusLabel,
  receiptLabel,
  saleTotal,
  saleVat,
  salesSummary,
  type Sale,
} from "../types";

type Props = {
  crops: Crop[];
  sales: Sale[];
  onOpenReceipt: (saleId: string) => void;
  onSelectCrop: (id: string) => void;
};

export default function AllCropsSales({ crops, sales, onOpenReceipt, onSelectCrop }: Props) {
  const totals = salesSummary(sales);
  const cropNames = new Map(crops.map((crop) => [crop.id, crop.name]));
  const ordered = [...sales].sort(
    (a, b) => b.dateSold.localeCompare(a.dateSold) || b.receiptNumber - a.receiptNumber,
  );

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🌿
          </span>
          <div>
            <h2 className="panel-title">All crops</h2>
            <p className="panel-sub">Customers, payments and receipts across every crop</p>
          </div>
        </div>
        <span className="chip">
          {formatCount(totals.count)} {totals.count === 1 ? "sale" : "sales"}
        </span>
      </div>

      <div className="sales-summary">
        <div className="summary-stat">
          <span className="summary-label">Total sales</span>
          <span className="summary-value">{formatCurrency(totals.totalSales)}</span>
          <span className="summary-sub">All crops combined</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Total cash</span>
          <span className="summary-value">{formatCurrency(totals.totalCash)}</span>
          <span className="summary-sub">Paid up front</span>
        </div>
        <div className="summary-stat summary-stat--credit">
          <span className="summary-label">Outstanding credit</span>
          <span className="summary-value">{formatCurrency(totals.totalCredit)}</span>
          <span className="summary-sub">Still owed by customers</span>
        </div>
      </div>

      <p className="field-hint all-crops-hint">
        Showing sales from every crop. Pick a crop above to log or edit a sale and to manage the
        farm receipt header.
      </p>

      <article className="card sales-ledger">
        <div className="card-head">
          <h3>Sales ledger</h3>
          <span className="card-kicker">
            {formatCount(totals.count)} {totals.count === 1 ? "record" : "records"}
          </span>
        </div>

        <div className="sales-table-wrap">
          <table className="sales-table">
            <thead>
              <tr>
                <th scope="col">Date sold</th>
                <th scope="col">Crop</th>
                <th scope="col">Customer</th>
                <th scope="col" className="num">
                  Boxes
                </th>
                <th scope="col" className="num">
                  Cost / box
                </th>
                <th scope="col" className="num">
                  Discount
                </th>
                <th scope="col" className="num">
                  VAT
                </th>
                <th scope="col" className="num">
                  Total
                </th>
                <th scope="col">Payment</th>
                <th scope="col">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {ordered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="sales-empty">
                    No sales logged yet. Select a crop to record its first sale.
                  </td>
                </tr>
              ) : (
                ordered.map((sale) => {
                  const status = paymentStatus(sale);
                  const cropName = cropNames.get(sale.cropId);
                  return (
                    <tr key={sale.id}>
                      <td className="sale-date">{formatPlantedDate(sale.dateSold)}</td>
                      <td>
                        {cropName ? (
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => onSelectCrop(sale.cropId)}
                          >
                            {cropName}
                          </button>
                        ) : (
                          <span className="sale-receipt-no">Deleted crop</span>
                        )}
                      </td>
                      <td>
                        <span className="sale-customer">
                          {formatCustomer(sale.customerName, sale.customerContact)}
                        </span>
                        <span className="sale-receipt-no">{receiptLabel(sale.receiptNumber)}</span>
                      </td>
                      <td className="num">{formatCount(sale.quantity)}</td>
                      <td className="num">{formatCurrency(sale.unitPrice)}</td>
                      <td className="num">
                        {sale.discount > 0 ? `− ${formatCurrency(sale.discount)}` : "—"}
                      </td>
                      <td className="num">{saleVat(sale) > 0 ? formatCurrency(saleVat(sale)) : "—"}</td>
                      <td className="num sale-total">{formatCurrency(saleTotal(sale))}</td>
                      <td>
                        <span className={`pay-pill pay-pill--${status}`}>
                          {paymentStatusLabel(status)}
                        </span>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="button-ghost button-ghost--small"
                            onClick={() => onOpenReceipt(sale.id)}
                          >
                            Receipt
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
