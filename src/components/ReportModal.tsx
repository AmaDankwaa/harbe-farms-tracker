import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { downloadPeriodReportPdf, type ReportInput } from "../reportPdf";
import { formatCurrency, round2, saleTotal, todayIso } from "../types";

type Props = {
  data: Omit<ReportInput, "from" | "to">;
  proUnlocked: boolean;
  onRequirePro: (run: () => void) => void;
  onClose: () => void;
};

function iso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function monthStart(offset: number): Date {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  return date;
}

function weekStart(): Date {
  const date = new Date();
  const weekday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - weekday);
  return date;
}

/**
 * Admin-only report builder. The founder picks any period and downloads a
 * detailed multi-page PDF covering sales, expenses, payroll, production,
 * inventory, customer orders and field logs.
 */
export default function ReportModal({ data, proUnlocked, onRequirePro, onClose }: Props) {
  const [from, setFrom] = useState(() => iso(monthStart(0)));
  const [to, setTo] = useState(() => todayIso());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const presets = useMemo(
    () => [
      { label: "This month", from: iso(monthStart(0)), to: todayIso() },
      { label: "Last month", from: iso(monthStart(-1)), to: iso(new Date(monthStart(0).getTime() - 86400000)) },
      { label: "This week", from: iso(weekStart()), to: todayIso() },
      {
        label: "Last 90 days",
        from: iso(new Date(Date.now() - 89 * 86400000)),
        to: todayIso(),
      },
      {
        label: "Year to date",
        from: `${new Date().getFullYear()}-01-01`,
        to: todayIso(),
      },
    ],
    [],
  );

  const preview = useMemo(() => {
    const inRange = (value: string) => {
      const day = (value || "").slice(0, 10);
      return Boolean(day) && day >= from && day <= to;
    };
    const sales = data.sales.filter((sale) => inRange(sale.dateSold));
    const revenue = round2(sales.reduce((sum, sale) => sum + saleTotal(sale), 0));
    const expenses = data.expenses.filter((expense) => inRange(expense.datePurchased));
    const pending = expenses.filter((expense) => expense.approval === "pending");
    const payroll = data.payslips.filter((payslip) => inRange(payslip.paidAt));
    const orders = data.orders.filter((order) => inRange(order.date)).length;
    return {
      sales: sales.length,
      revenue,
      expenses: expenses.length,
      expenseTotal: round2(
        expenses
          .filter((expense) => expense.approval !== "pending")
          .reduce((sum, expense) => sum + expense.amount, 0),
      ),
      pending: pending.length,
      payslips: payroll.length,
      orders,
    };
  }, [data, from, to]);

  const valid = Boolean(from && to && from <= to);

  async function generate(force = false) {
    if (!valid) return;
    // Reports are never paid for: one rewarded video unlocks this download.
    if (!force && !proUnlocked) {
      onRequirePro(() => void generate(true));
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await downloadPeriodReportPdf({ ...data, from, to });
      setDone("Report downloaded. Open it from your device's Downloads or Files.");
    } catch {
      setError("Could not build the PDF. Please try again.");
    } finally {
      setBusy(false);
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
        className="receipt-modal report-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Generate a detailed period report"
      >
        <div className="receipt-actions">
          <button type="button" className="receipt-close" onClick={onClose} aria-label="Close report">
            ×
          </button>
        </div>

        <div className="report-body">
          <p className="eyebrow">Admin only</p>
          <h2 className="report-title">📄 Detailed period report</h2>
          <p className="report-sub">
            Pick the period and download a printable PDF of sales, expenses, payroll, production,
            inventory, customer orders and field logs. Sync first if other devices captured entries.
          </p>

          <div className="report-presets" role="group" aria-label="Quick periods">
            {presets.map((preset) => {
              const active = preset.from === from && preset.to === to;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`report-preset ${active ? "is-active" : ""}`}
                  onClick={() => {
                    setFrom(preset.from);
                    setTo(preset.to);
                    setDone(null);
                    setError(null);
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="report-dates">
            <label>
              <span>From</span>
              <input
                type="date"
                className="date-input"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setDone(null);
                }}
              />
            </label>
            <label>
              <span>To</span>
              <input
                type="date"
                className="date-input"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  setDone(null);
                }}
              />
            </label>
          </div>

          {!valid ? (
            <p className="receipt-error" role="alert">
              Choose a valid period: the start date must be on or before the end date.
            </p>
          ) : (
            <div className="report-preview">
              <div>
                <span>Sales in period</span>
                <strong>{preview.sales}</strong>
                <small>{formatCurrency(preview.revenue)} revenue</small>
              </div>
              <div>
                <span>Expenses</span>
                <strong>{preview.expenses}</strong>
                <small>
                  {formatCurrency(preview.expenseTotal)} approved
                  {preview.pending > 0 ? ` · ${preview.pending} pending` : ""}
                </small>
              </div>
              <div>
                <span>Payroll</span>
                <strong>{preview.payslips}</strong>
                <small>payslips released</small>
              </div>
              <div>
                <span>Customer orders</span>
                <strong>{preview.orders}</strong>
                <small>taken in period</small>
              </div>
            </div>
          )}

          {error ? (
            <p className="receipt-error" role="alert">
              {error}
            </p>
          ) : null}
          {done ? (
            <p className="report-done" role="status">
              ✅ {done}
            </p>
          ) : null}

          {!proUnlocked ? (
            <p className="report-lock-note">
              🎬 The totals above are free, and so is the report. Watch one short video ad and the
              PDF downloads automatically — no payment needed.
            </p>
          ) : null}

          <button
            type="button"
            className="report-generate"
            onClick={() => void generate()}
            disabled={busy || !valid}
          >
            {busy ? (
              "Building the PDF…"
            ) : (
              <>
                Download detailed PDF report
                {!proUnlocked ? <span className="report-pro-badge">AD</span> : null}
              </>
            )}
          </button>
          <p className="report-hint">
            The PDF is generated on this device and includes every matching entry, not a summary
            sample. It may take a moment for long periods.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
