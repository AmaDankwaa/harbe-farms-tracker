import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { renderStatementImage } from "../receiptImage";
import {
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  paymentStatus,
  paymentStatusLabel,
  poultryEggs,
  poultrySaleTotal,
  farmContactLine,
  receiptLabel,
  type FarmProfile,
  type PoultrySale,
} from "../types";

type Props = {
  sale: PoultrySale;
  farm: FarmProfile;
  locationName: string;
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

/** Printable and shareable poultry receipt, built from the shared receipt renderer. */
export default function PoultryReceiptModal({
  sale,
  farm,
  locationName,
  proUnlocked,
  onRequirePro,
  onClose,
}: Props) {
  const [busy, setBusy] = useState<"pdf" | "image" | null>(null);
  const [error, setError] = useState("");
  const status = paymentStatus(sale);
  const statusLabel = paymentStatusLabel(status);
  const total = poultrySaleTotal(sale);
  const receiptNumber = receiptLabel(sale.receiptNumber);
  const dateLabel = formatPlantedDate(sale.dateSold);
  const customer = formatCustomer(sale.customerName, sale.customerContact);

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
      reference: receiptNumber,
      issuedLabel: dateLabel,
      validUntilLabel: "",
      customer,
      unitLabel: "Crates",
      lines: [
        {
          dateLabel,
          cropName: `Crates of eggs${sale.batch ? ` · ${sale.batch}` : ""}`,
          receiptNumber,
          quantity: sale.crates,
          total,
        },
      ],
      subtotal: total,
      discount: 0,
      vat: 0,
      total,
      cash: sale.cashAmount,
      credit: sale.creditAmount,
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
      link.download = `poultry-receipt-REC-${sale.receiptNumber}.png`;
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
      pdf.save(`poultry-receipt-REC-${sale.receiptNumber}.pdf`);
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
        aria-label={`Poultry receipt ${receiptNumber} for ${sale.customerName || "customer"}`}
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
                {locationName ? `${locationName} · ` : ""}
                {farm.details || "Farm contact details"}
              </p>
              {farmContactLine(farm) ? (
                <p className="receipt-farm-details">{farmContactLine(farm)}</p>
              ) : null}
            </div>
          </div>

          <div className="receipt-meta">
            <div>
              <span className="receipt-label">Receipt number</span>
              <span className="receipt-strong">{receiptNumber}</span>
            </div>
            <div className="receipt-meta-right">
              <span className="receipt-label">Date sold</span>
              <span className="receipt-strong">{dateLabel}</span>
            </div>
          </div>

          <div className="receipt-customer">
            <span className="receipt-label">Billed to</span>
            <span>{customer}</span>
          </div>

          <table className="receipt-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Crates</th>
                <th scope="col">Eggs</th>
                <th scope="col">Cost / crate</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <span className="receipt-item">Crates of eggs</span>
                  <span className="receipt-item-sub">{sale.batch || "Poultry"}</span>
                </td>
                <td>{sale.crates.toLocaleString()}</td>
                <td>{poultryEggs(sale).toLocaleString()}</td>
                <td>{formatCurrency(sale.pricePerCrate)}</td>
                <td className="receipt-item-total">{formatCurrency(total)}</td>
              </tr>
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
                <span>{formatCurrency(sale.cashAmount)}</span>
              </div>
              <div className="receipt-total-row">
                <span>Credit balance due</span>
                <span>{formatCurrency(sale.creditAmount)}</span>
              </div>
            </div>
          </div>

          <div className="receipt-footer">
            <p className="receipt-thankyou">Thank you for your business.</p>
            <p className="receipt-note">
              {farm.details || "Contact the farm for questions about this receipt."}
            </p>
            <p className="receipt-note">
              Receipt {receiptNumber} · Issued {dateLabel} · {customer}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
