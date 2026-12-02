import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { renderStatementImage } from "../receiptImage";
import {
  farmContactLine,
  fishSaleTotal,
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  paymentStatusLabel,
  receiptLabel,
  statementStatus,
  todayIso,
  type FarmProfile,
  type FishCustomerSummary,
  type FishDivision,
} from "../types";

type Props = {
  customer: FishCustomerSummary;
  division: FishDivision;
  farm: FarmProfile;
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

/**
 * Client receipt for the fish farm: everything one buyer took from the
 * hatchery (fingerlings) or the grow-out ponds (table fish) on one document.
 */
export default function FishStatementModal({
  customer,
  division,
  farm,
  proUnlocked,
  onRequirePro,
  onClose,
}: Props) {
  const [busy, setBusy] = useState<"pdf" | "image" | null>(null);
  const [error, setError] = useState("");

  const divisionLabel = division === "hatchery" ? "Hatchery" : "Grow-out";
  const purchases = [...customer.sales].sort(
    (a, b) => a.dateSold.localeCompare(b.dateSold) || a.receiptNumber - b.receiptNumber,
  );
  const firstReceipt = purchases.reduce(
    (lowest, sale) => Math.min(lowest, sale.receiptNumber),
    purchases[0]?.receiptNumber ?? 0,
  );
  const reference = `#CUS-${firstReceipt}`;
  const issuedLabel = formatPlantedDate(todayIso());
  const customerLabel = formatCustomer(customer.name, customer.contact);
  const status = statementStatus({ totalCash: customer.cash, totalCredit: customer.credit });
  const statusLabel = paymentStatusLabel(status);
  const total = customer.total;
  const fileBase = `fish-client-receipt-${reference.replace(/[^A-Za-z0-9-]/g, "")}-${customer.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "customer"}`;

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

  async function image() {
    return renderStatementImage({
      farmName: farm.name,
      farmDetails: [farm.details, farmContactLine(farm)].filter(Boolean).join(" · "),
      logo: farm.logo,
      mode: "receipt",
      reference,
      issuedLabel,
      validUntilLabel: "",
      customer: customerLabel,
      unitLabel: "Fish",
      lines: purchases.map((sale) => ({
        dateLabel: formatPlantedDate(sale.dateSold),
        cropName: sale.batchName
          ? `${sale.fishType} · ${sale.batchName}`
          : `${sale.fishType} (${divisionLabel})`,
        receiptNumber: receiptLabel(sale.receiptNumber),
        quantity: sale.quantity,
        total: fishSaleTotal(sale),
      })),
      subtotal: total,
      discount: 0,
      vat: 0,
      total,
      cash: customer.cash,
      credit: customer.credit,
      status,
      statusLabel,
    });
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
      const canvas = await image();
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `${fileBase}.png`;
      link.click();
    } catch {
      setError("Could not create the image. Try printing the receipt instead.");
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
      const canvas = await image();
      const { jsPDF } = await import("jspdf");
      const width = 360;
      const height = Math.round((canvas.height / canvas.width) * width);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: [width, height],
        compress: true,
      });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, width, height);
      pdf.save(`${fileBase}.pdf`);
    } catch {
      setError("Could not create the PDF. Try printing the receipt instead.");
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
        aria-label={`${divisionLabel} client receipt for ${customer.name}`}
      >
        <div className="receipt-actions">
          <button
            type="button"
            className="receipt-action receipt-action--primary"
            onClick={() => window.print()}
          >
            Print Receipt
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
            className="receipt-close"
            onClick={onClose}
            aria-label="Close receipt"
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
              <p className="receipt-farm-details">
                {divisionLabel} · {farm.details || "Farm contact details"}
              </p>
              {farmContactLine(farm) ? (
                <p className="receipt-farm-details">{farmContactLine(farm)}</p>
              ) : null}
            </div>
          </div>

          <div className="receipt-meta">
            <div>
              <span className="receipt-label">Reference</span>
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
                <th scope="col">Item</th>
                <th scope="col">Fish</th>
                <th scope="col">Receipt</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((sale) => (
                <tr key={sale.id}>
                  <td>
                    <span className="receipt-item">{sale.fishType}</span>
                    <span className="receipt-item-sub">
                      {sale.batchName || divisionLabel} · {formatPlantedDate(sale.dateSold)}
                    </span>
                  </td>
                  <td>
                    {formatCount(sale.quantity)}
                    {sale.unit === "kg" ? " kg" : ""}
                  </td>
                  <td>{receiptLabel(sale.receiptNumber)}</td>
                  <td className="receipt-item-total">{formatCurrency(fishSaleTotal(sale))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="receipt-payment">
            <div>
              <span className="receipt-label">Payment status</span>
              <span className={`pay-pill pay-pill--${status}`}>{statusLabel}</span>
            </div>
            <div className="receipt-totals">
              <div className="receipt-total-row receipt-total-row--strong">
                <span>Total amount</span>
                <span>{formatCurrency(total)}</span>
              </div>
              <div className="receipt-total-row">
                <span>Cash paid</span>
                <span>{formatCurrency(customer.cash)}</span>
              </div>
              <div className="receipt-total-row">
                <span>Credit balance due</span>
                <span>{formatCurrency(customer.credit)}</span>
              </div>
            </div>
          </div>

          <div className="receipt-footer">
            <p className="receipt-thankyou">Thank you for your business.</p>
            <p className="receipt-note">
              {farm.details || "Contact the farm for questions about this receipt."}
            </p>
            <p className="receipt-note">
              {reference} · Issued {issuedLabel} · {formatCount(purchases.length)}{" "}
              {purchases.length === 1 ? "purchase" : "purchases"}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
