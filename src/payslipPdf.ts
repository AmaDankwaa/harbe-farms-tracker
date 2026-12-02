import {
  formatCurrency,
  formatMonth,
  type FarmProfile,
  type Payslip,
} from "./types";

export function payslipFileName(payslip: Payslip): string {
  return `payslip-${payslip.staffId}-${payslip.month}-${payslip.kind}.pdf`;
}

/**
 * Staff-facing payslip download. Built on the same jsPDF dependency used by
 * receipts and statements, so it prints cleanly or saves as a PDF.
 */
export async function downloadPayslipPdf(
  payslip: Payslip,
  farm: FarmProfile,
  specialPartner = false,
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;

  // Header band
  pdf.setFillColor(23, 53, 31);
  pdf.rect(0, 0, pageWidth, 108, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(farm.name || "Farm", margin, 48);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(farm.details || "Payslip", margin, 68);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text("PAYSLIP", pageWidth - margin, 52, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(
    `${payslip.kind === "bonus" ? "Annual bonus" : "Monthly salary"} · ${formatMonth(payslip.month)}`,
    pageWidth - margin,
    70,
    { align: "right" },
  );

  // Staff block
  let y = 148;
  pdf.setTextColor(29, 42, 31);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(payslip.staffName || "Staff member", margin, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(116, 128, 111);
  pdf.text(payslip.jobTitle || "No job title", margin, y + 16);
  if (specialPartner) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(138, 91, 18);
    pdf.text("* SPECIAL BUSINESS PARTNER", margin, y + 31);
  }

  const meta: [string, string][] = [
    ["Staff ID", payslip.staffId],
    ["Pay period", formatMonth(payslip.month)],
    ["Paid on", new Date(payslip.paidAt).toLocaleDateString()],
    ["Payslip ref", `PS-${payslip.staffId}-${payslip.month}`],
  ];
  y += 46;
  pdf.setTextColor(29, 42, 31);
  meta.forEach(([label, value], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = margin + column * (contentWidth / 2);
    const rowY = y + row * 38;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(116, 128, 111);
    pdf.text(label.toUpperCase(), x, rowY);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(29, 42, 31);
    pdf.text(value, x, rowY + 15);
  });

  // Earnings table
  y += 92;
  pdf.setFillColor(238, 243, 232);
  pdf.rect(margin, y, contentWidth, 30, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(23, 53, 31);
  pdf.text("DESCRIPTION", margin + 12, y + 19);
  pdf.text("AGREED PAY", margin + contentWidth * 0.6, y + 19, { align: "right" });
  pdf.text("AMOUNT", margin + contentWidth - 12, y + 19, { align: "right" });

  y += 30;
  const rowHeight = 34;
  pdf.setDrawColor(228, 222, 206);
  pdf.line(margin, y, margin + contentWidth, y);

  const rows: [string, string, string][] = [
    [
      payslip.label ||
        (payslip.kind === "bonus" ? "Annual bonus" : `Salary — ${formatMonth(payslip.month)}`),
      payslip.kind === "bonus"
        ? `${payslip.percent}% of reserve wallet`
        : payslip.monthlySalary > 0
          ? `${formatCurrency(payslip.monthlySalary)} / month`
          : "No fixed monthly figure",
      formatCurrency(payslip.amount),
    ],
    [
      "Wallet balance when released",
      "",
      formatCurrency(payslip.walletAvailable),
    ],
  ];

  for (const [label, share, amount] of rows) {
    y += rowHeight;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(29, 42, 31);
    pdf.text(label, margin + 12, y - 10);
    pdf.setTextColor(116, 128, 111);
    pdf.text(share, margin + contentWidth * 0.6, y - 10, { align: "right" });
    pdf.setTextColor(29, 42, 31);
    pdf.setFont("helvetica", "bold");
    pdf.text(amount, margin + contentWidth - 12, y - 10, { align: "right" });
    pdf.setDrawColor(228, 222, 206);
    pdf.setFont("helvetica", "normal");
    pdf.line(margin, y + 6, margin + contentWidth, y + 6);
  }

  // Net pay
  y += 62;
  pdf.setFillColor(23, 53, 31);
  pdf.rect(margin, y, contentWidth, 64, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text("NET PAY", margin + 16, y + 24);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text(formatCurrency(payslip.amount), margin + contentWidth - 16, y + 40, {
    align: "right",
  });

  // Footnotes
  y += 96;
  pdf.setTextColor(116, 128, 111);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const notes = [
    "Paid from the farm's virtual salary wallet, funded by completed sales.",
    "The agreed pay is the monthly figure admin approved from the plan for this job title.",
    "When the wallet holds less than the agreed payroll, the month is shared out in proportion.",
    "Wallets may run into the negative when the month's costs exceed the money available.",
  ];
  notes.forEach((note, index) => {
    pdf.text(note, margin, y + index * 14);
  });

  pdf.setFontSize(8);
  pdf.text(
    `Generated ${new Date().toLocaleString()} · this payslip is a record of payment from the farm wallet.`,
    margin,
    pageHeight - 48,
  );

  pdf.save(payslipFileName(payslip));
}
