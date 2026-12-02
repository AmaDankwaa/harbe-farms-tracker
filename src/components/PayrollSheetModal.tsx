import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  payrollSheetFileName,
  renderPayrollSheetImage,
  type PayrollSheetData,
} from "../payrollSheet";
import { formatCurrency } from "../types";

type Props = {
  data: PayrollSheetData;
  proUnlocked: boolean;
  /** Reports are free; this opens the rewarded video that unlocks one download. */
  onRequirePro: (run: () => void) => void;
  onClose: () => void;
};

/**
 * One-spreadsheet view of every staff member and their monthly salary. It can
 * be printed, saved as a PDF or downloaded as an image, like a receipt.
 */
export default function PayrollSheetModal({ data, proUnlocked, onRequirePro, onClose }: Props) {
  const [busy, setBusy] = useState<"pdf" | "image" | null>(null);
  const [error, setError] = useState("");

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

  async function downloadImage(force = false) {
    if (busy) return;
    if (!force && !proUnlocked) {
      onRequirePro(() => void downloadImage(true));
      return;
    }
    setError("");
    setBusy("image");
    try {
      const canvas = renderPayrollSheetImage(data);
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `${payrollSheetFileName(data)}.png`;
      link.click();
    } catch {
      setError("Could not create the image. Try printing the sheet instead.");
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
      const canvas = renderPayrollSheetImage(data);
      const { jsPDF } = await import("jspdf");
      const width = 842;
      const height = (canvas.height / canvas.width) * width;
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: [width, height],
        compress: true,
      });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, width, height);
      pdf.save(`${payrollSheetFileName(data)}.pdf`);
    } catch {
      setError("Could not create the PDF. Try printing the sheet instead.");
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
        className="receipt-modal payroll-sheet-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Payroll sheet for all staff"
      >
        <div className="receipt-actions">
          <button
            type="button"
            className="receipt-action receipt-action--primary"
            onClick={() => window.print()}
          >
            Print sheet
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
            aria-label="Close payroll sheet"
          >
            ×
          </button>
        </div>

        {error ? <p className="receipt-error">{error}</p> : null}

        <div className="receipt-paper payroll-sheet-paper">
          <header className="payroll-sheet-head">
            <div>
              <h2>{data.farmName || "Farm"}</h2>
              <p>{data.farmDetails || "Payroll sheet"}</p>
            </div>
            <div className="payroll-sheet-head-side">
              <strong>PAYROLL SHEET</strong>
              <span>
                {data.monthLabel} · {data.rows.length} staff
              </span>
            </div>
          </header>

          <p className="payroll-sheet-kicker">
            All employee details and approved monthly salary · generated {data.generatedLabel}
          </p>

          <table className="payroll-sheet-table">
            <thead>
              <tr>
                <th scope="col">Staff ID</th>
                <th scope="col">Name</th>
                <th scope="col">Job title</th>
                <th scope="col">Branch</th>
                <th scope="col">Joined</th>
                <th scope="col" className="num">
                  Monthly pay
                </th>
                <th scope="col">Status</th>
                <th scope="col" className="num">
                  This month
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 ? (
                <tr>
                  <td colSpan={8}>No staff on the payroll yet.</td>
                </tr>
              ) : (
                data.rows.map((row) => (
                  <tr key={row.staffId}>
                    <td>
                      <span className="staff-id">{row.staffId}</span>
                    </td>
                    <td>{row.name}</td>
                    <td>{row.jobTitle || "—"}</td>
                    <td>{row.branch}</td>
                    <td>{row.joinedLabel}</td>
                    <td className="num">
                      {row.monthlySalary > 0 ? formatCurrency(row.monthlySalary) : "—"}
                    </td>
                    <td>
                      <span
                        className={`payroll-sheet-status ${
                          row.status === "Approved"
                            ? "payroll-sheet-status--ok"
                            : row.status === "Pending"
                              ? "payroll-sheet-status--pending"
                              : ""
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="num">
                      {row.thisMonth == null ? "—" : formatCurrency(row.thisMonth)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="payroll-sheet-totals">
            <div className="payroll-sheet-total">
              <span>Approved monthly payroll</span>
              <strong>{formatCurrency(data.approvedTotal)}</strong>
            </div>
            <div className="payroll-sheet-total">
              <span>Awaiting admin approval</span>
              <strong>{formatCurrency(data.pendingTotal)}</strong>
            </div>
            <div className="payroll-sheet-total">
              <span>Released for {data.monthLabel}</span>
              <strong>{formatCurrency(data.monthTotal)}</strong>
            </div>
          </div>

          <p className="payroll-sheet-note">
            Monthly pay is the real cedi figure approved from the master plan. Pending figures stay
            out of the payroll until admin approves them, and a month the wallet cannot cover is
            shared out in proportion to the approved figures.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
