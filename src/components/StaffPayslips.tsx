import { useState } from "react";
import {
  formatCurrency,
  formatMonth,
  formatPlantedDate,
  monthKey,
  type FarmProfile,
  type Payslip,
  type Staff,
} from "../types";
import { downloadPayslipPdf } from "../payslipPdf";

type Props = {
  member: Staff;
  payslips: Payslip[];
  farm: FarmProfile;
};

/**
 * Read-only staff tab. Once admin releases a payroll month, the payslip shows
 * here and the staff member can download their own PDF copy.
 */
export default function StaffPayslips({ member, payslips, farm }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const ordered = [...payslips].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const totalPaid = payslips.reduce((sum, payslip) => sum + payslip.amount, 0);
  const thisYear = payslips
    .filter((payslip) => payslip.month.startsWith(String(new Date().getFullYear())))
    .reduce((sum, payslip) => sum + payslip.amount, 0);
  const currentMonth = payslips.find(
    (payslip) => payslip.kind === "salary" && payslip.month === monthKey(),
  );

  async function download(payslip: Payslip) {
    setBusyId(payslip.id);
    try {
      await downloadPayslipPdf(payslip, farm, member.specialPartner === true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            🧾
          </span>
          <div>
            <h2 className="panel-title">My payslips</h2>
            <p className="panel-sub">
              {member.name} · Staff ID {member.id} · {member.jobTitle}
            </p>
            {member.specialPartner ? (
              <span className="partner-badge">⭐ Special Business Partner</span>
            ) : null}
          </div>
        </div>
        <span className="chip">
          {member.salaryStatus === "approved"
            ? `${formatCurrency(member.monthlySalary)} a month`
            : "Pay pending approval"}
        </span>
      </div>

      <div className="sales-summary salary-summary">
        <div className="summary-stat">
          <span className="summary-label">This month</span>
          <span className="summary-value">
            {formatCurrency(currentMonth?.amount ?? 0)}
          </span>
          <span className="summary-sub">
            {currentMonth ? `Paid ${formatPlantedDate(currentMonth.paidAt.slice(0, 10))}` : "Not paid yet"}
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Paid this year</span>
          <span className="summary-value">{formatCurrency(thisYear)}</span>
          <span className="summary-sub">{new Date().getFullYear()}</span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Total received</span>
          <span className="summary-value">{formatCurrency(totalPaid)}</span>
          <span className="summary-sub">{payslips.length} payslips</span>
        </div>
      </div>

      <article className="card sales-ledger">
        <div className="card-head">
          <h3>Downloadable payslips</h3>
          <span className="card-kicker">{ordered.length} issued</span>
        </div>

        {ordered.length === 0 ? (
          <p className="log-empty log-empty--flush">
            No payslips yet. They appear here as soon as admin releases the month&apos;s salary.
          </p>
        ) : (
          <div className="sales-table-wrap">
            <table className="sales-table payslip-table">
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Type</th>
                  <th scope="col" className="num">
                    Monthly pay
                  </th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col">Paid</th>
                  <th scope="col">Payslip</th>
                </tr>
              </thead>
              <tbody>
                {ordered.map((payslip) => (
                  <tr key={payslip.id}>
                    <td>{formatMonth(payslip.month)}</td>
                    <td>
                      <span className="expense-category">
                        {payslip.kind === "bonus" ? payslip.label : "Salary"}
                      </span>
                    </td>
                    <td className="num">
                      {payslip.monthlySalary > 0
                        ? `${formatCurrency(payslip.monthlySalary)} / mo`
                        : `${payslip.percent}% of reserve`}
                    </td>
                    <td className="num sale-total">{formatCurrency(payslip.amount)}</td>
                    <td className="sale-date">{formatPlantedDate(payslip.paidAt.slice(0, 10))}</td>
                    <td>
                      <button
                        type="button"
                        className="link-button"
                        disabled={busyId === payslip.id}
                        onClick={() => void download(payslip)}
                      >
                        {busyId === payslip.id ? "Preparing…" : "Download PDF"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
}
