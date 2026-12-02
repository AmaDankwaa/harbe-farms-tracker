import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Crop } from "../crops";
import { renderStatementImage, type StatementImageData, type StatementMode } from "../receiptImage";
import {
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  paymentStatusLabel,
  receiptLabel,
  round2,
  saleDiscount,
  saleSubtotal,
  saleTotal,
  saleVat,
  statementStatus,
  farmContactLine,
  todayIso,
  type CustomerSummary,
  type FarmProfile,
} from "../types";

type Props = {
  customer: CustomerSummary;
  crops: Crop[];
  farm: FarmProfile;
  mode: StatementMode;
  onChangeMode: (mode: StatementMode) => void;
  proUnlocked: boolean;
  onRequirePro: (run: () => void) => void;
  onClose: () => void;
};

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "F";
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/** Proforma invoices stay valid for this many days from issue. */
const PROFORMA_VALID_DAYS = 14;

function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function StatementModal({
  customer,
  crops,
  farm,
  mode,
  onChangeMode,
  proUnlocked,
  onRequirePro,
  onClose,
}: Props) {
  const [busy, setBusy] = useState<"pdf" | "image" | null>(null);
  const [error, setError] = useState("");
  const proforma = mode === "proforma";

  const cropNames = new Map(crops.map((crop) => [crop.id, crop.name]));
  const purchases = [...customer.sales].sort(
    (a, b) => a.dateSold.localeCompare(b.dateSold) || a.receiptNumber - b.receiptNumber,
  );
  const firstReceipt = purchases.reduce(
    (lowest, sale) => Math.min(lowest, sale.receiptNumber),
    purchases[0]?.receiptNumber ?? 0,
  );
  const reference = `${proforma ? "#PRO" : "#CUS"}-${firstReceipt}`;
  const issuedLabel = formatPlantedDate(todayIso());
  const validUntilLabel = formatPlantedDate(addDaysIso(PROFORMA_VALID_DAYS));
  const customerLabel = formatCustomer(customer.name, customer.contact);
  const status = statementStatus(customer.totals);
  const statusLabel = paymentStatusLabel(status);

  const subtotal = round2(purchases.reduce((total, sale) => total + saleSubtotal(sale), 0));
  const discount = round2(purchases.reduce((total, sale) => total + saleDiscount(sale), 0));
  const vat = round2(purchases.reduce((total, sale) => total + saleVat(sale), 0));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    document.body.classList.add("receipt-open");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("receipt-open");
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  function buildData(): StatementImageData {
    return {
      farmName: farm.name,
      farmDetails: [farm.details, farmContactLine(farm)].filter(Boolean).join(" · "),
      logo: farm.logo,
      mode,
      reference,
      issuedLabel,
      validUntilLabel,
      customer: customerLabel,
      lines: purchases.map((sale) => ({
        dateLabel: formatPlantedDate(sale.dateSold),
        cropName: cropNames.get(sale.cropId) ?? "Deleted crop",
        receiptNumber: receiptLabel(sale.receiptNumber),
        quantity: sale.quantity,
        total: saleTotal(sale),
      })),
      subtotal,
      discount,
      vat,
      total: customer.totals.totalSales,
      cash: customer.totals.totalCash,
      credit: customer.totals.totalCredit,
      status,
      statusLabel,
    };
  }

  function fileStem(): string {
    return `${proforma ? "proforma" : "customer-receipt"}-${reference.replace("#", "")}`;
  }

  async function downloadImage(force = false) {
    if (busy) return;
    if (!force && !proUnlocked) {
      onRequirePro(() => void downloadImage(true));
      return;
    }
    setError("");
    setBusy("image");
    try {
      const canvas = await renderStatementImage(buildData());
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `${fileStem()}.png`;
      link.click();
    } catch {
      setError("Could not create the image. Try printing the document instead.");
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf(force = false) {
    if (busy) return;
    if (!force && !proUnlocked) {
      onRequirePro(() => void downloadPdf(true));
      return;
    }
    setError("");
    setBusy("pdf");
    try {
      const canvas = await renderStatementImage(buildData());
      const { jsPDF } = await import("jspdf");
      const width = 360;
      const height = (canvas.height / canvas.width) * width;
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: [width, height],
        compress: true,
      });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, width, height);
      pdf.save(`${fileStem()}.pdf`);
    } catch {
      setError("Could not create the PDF. Try printing the document instead.");
    } finally {
      setBusy(null);
    }
  }

  return createPortal(
    <div
      className="receipt-overlay"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="receipt-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${proforma ? "Proforma invoice" : "Customer receipt"} ${reference} for ${customer.name}`}
      >
        <div className="receipt-actions">
          <button
            type="button"
            className="receipt-action receipt-action--primary"
            onClick={() => window.print()}
          >
            Print {proforma ? "Proforma" : "Receipt"}
          </button>
          <button
            type="button"
            className="receipt-action"
            onClick={() => void downloadPdf()}
            disabled={busy !== null}
          >
            {busy === "pdf" ? "Preparing PDF…" : "Download PDF"}
          </button>
          <button
            type="button"
            className="receipt-action"
            onClick={() => void downloadImage()}
            disabled={busy !== null}
          >
            {busy === "image" ? "Preparing image…" : "Download Image"}
          </button>
          <button
            type="button"
            className="receipt-action receipt-action--switch"
            onClick={() => onChangeMode(proforma ? "receipt" : "proforma")}
          >
            {proforma ? "View as receipt" : "View as proforma"}
          </button>
          <button
            type="button"
            className="receipt-close"
            onClick={onClose}
            aria-label="Close document"
          >
            ×
          </button>
        </div>

        {error ? (
          <p className="receipt-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="receipt-paper">
          <div className="receipt-brand">
            <div className="receipt-logo">
              {farm.logo ? (
                <img src={farm.logo} alt={`${farm.name || "Farm"} logo`} />
              ) : (
                <span>{initials(farm.name)}</span>
              )}
            </div>
            <div className="receipt-brand-text">
              <p className="receipt-farm-name">{farm.name || "Farm name"}</p>
              <p className="receipt-farm-details">{farm.details || "Farm contact details"}</p>
              {farmContactLine(farm) ? (
                <p className="receipt-farm-details">{farmContactLine(farm)}</p>
              ) : null}
            </div>
          </div>

          <div className="receipt-meta">
            <div>
              <span className="receipt-label">
                {proforma ? "Proforma invoice" : "Customer receipt"}
              </span>
              <span className="receipt-strong">{reference}</span>
            </div>
            <div className="receipt-meta-right">
              <span className="receipt-label">Issued</span>
              <span className="receipt-strong">{issuedLabel}</span>
            </div>
          </div>

          <div className="receipt-customer">
            <span className="receipt-label">Billed to</span>
            <span>{customerLabel}</span>
          </div>

          <table className="receipt-table">
            <thead>
              <tr>
                <th scope="col">Purchase</th>
                <th scope="col">Boxes</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((sale) => (
                <tr key={sale.id}>
                  <td>
                    <span className="receipt-item">
                      {cropNames.get(sale.cropId) ?? "Deleted crop"}
                    </span>
                    <span className="receipt-item-sub">
                      {formatPlantedDate(sale.dateSold)} · {receiptLabel(sale.receiptNumber)} ·{" "}
                      {formatCurrency(sale.unitPrice)}/box
                    </span>
                  </td>
                  <td>{formatCount(sale.quantity)}</td>
                  <td className="receipt-item-total">{formatCurrency(saleTotal(sale))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="receipt-payment">
            {proforma ? (
              <div>
                <span className="receipt-label">Valid until</span>
                <span className="receipt-strong">{validUntilLabel}</span>
                <p className="receipt-note receipt-note--block">
                  Proforma only — not a receipt. Goods are reserved until this date.
                </p>
              </div>
            ) : (
              <div>
                <span className="receipt-label">Payment status</span>
                <span className={`pay-pill pay-pill--${status}`}>{statusLabel}</span>
              </div>
            )}
            <div className="receipt-totals">
              <div className="receipt-total-row">
                <span>Box subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {discount > 0 ? (
                <div className="receipt-total-row">
                  <span>Discount</span>
                  <span>− {formatCurrency(discount)}</span>
                </div>
              ) : null}
              {vat > 0 ? (
                <div className="receipt-total-row">
                  <span>VAT</span>
                  <span>{formatCurrency(vat)}</span>
                </div>
              ) : null}
              <div className="receipt-total-row receipt-total-row--strong">
                <span>{proforma ? "Total due" : "Total purchases"}</span>
                <span>{formatCurrency(customer.totals.totalSales)}</span>
              </div>
              {proforma ? null : (
                <>
                  <div className="receipt-total-row">
                    <span>Cash paid</span>
                    <span>{formatCurrency(customer.totals.totalCash)}</span>
                  </div>
                  <div className="receipt-total-row">
                    <span>Credit balance due</span>
                    <span>{formatCurrency(customer.totals.totalCredit)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="receipt-footer">
            <p className="receipt-thankyou">
              {proforma ? "We look forward to supplying you." : "Thank you for your business."}
            </p>
            <p className="receipt-note">
              {formatCount(customer.totals.count)}{" "}
              {customer.totals.count === 1 ? "purchase" : "purchases"} on this{" "}
              {proforma ? "proforma invoice" : "customer receipt"}.
            </p>
            <p className="receipt-note">
              {proforma ? "Proforma" : "Receipt"} {reference} · Issued {issuedLabel} ·{" "}
              {customerLabel}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
