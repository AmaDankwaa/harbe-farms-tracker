import {
  formatMonth,
  formatPlantedDate,
  round2,
  saleTotal,
  type Branch,
  type CollectionEntry,
  type CustomerOrder,
  type DiscardEntry,
  type Expense,
  type FarmProfile,
  type OpsLogEntry,
  type Payslip,
  type PlasticType,
  type Records,
  type Sale,
  type Staff,
} from "./types";
import { JOB_TITLE_OPTIONS } from "./permissions";

/**
 * Detailed farm report for any date range, printed to a multi-page PDF.
 * Only the Founder/Owner (or an Owner-Rest delegate) sees the button that
 * calls this, so the report may include full customer and payroll figures.
 */

export type ReportInput = {
  from: string;
  to: string;
  farm: FarmProfile;
  branches: Branch[];
  crops: { id: string; name: string }[];
  sales: Sale[];
  expenses: Expense[];
  payslips: Payslip[];
  records: Records;
  plastics: PlasticType[];
  collections: CollectionEntry[];
  discards: DiscardEntry[];
  opsLogs: OpsLogEntry[];
  orders: CustomerOrder[];
  staff: Staff[];
};

const GREEN = [23, 53, 31] as const;
const MUTED = [116, 128, 111] as const;
const INK = [29, 42, 31] as const;
const LINE = [228, 222, 206] as const;
const SOFT = [238, 243, 232] as const;

function money(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const [whole, cents] = Math.abs(safe).toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${safe < 0 ? "-" : ""}GHS ${grouped}.${cents}`;
}

function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function dateOf(value: string): string {
  return (value || "").slice(0, 10);
}

function dayLabel(value: string): string {
  return value ? formatPlantedDate(value.slice(0, 10)) : "—";
}

function shortName(name: string): string {
  const match = (JOB_TITLE_OPTIONS as readonly string[]).find((title) => title === name);
  return match ?? name;
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "farm"
  );
}

export function reportFileName(input: Pick<ReportInput, "farm" | "from" | "to">): string {
  return `${slug(input.farm.name)}-report-${input.from}-to-${input.to}.pdf`;
}

export async function buildPeriodReportPdf(input: ReportInput) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 40;
  const width = pageWidth - margin * 2;
  const bottom = pageHeight - 64;
  const { from, to } = input;

  const inRange = (value: string): boolean => {
    const day = dateOf(value);
    return Boolean(day) && day >= from && day <= to;
  };

  const cropNames = new Map(input.crops.map((crop) => [crop.id, crop.name]));
  const branchNames = new Map(input.branches.map((branch) => [branch.id, branch.name]));
  const plasticNames = new Map(input.plastics.map((plastic) => [plastic.id, plastic.name]));
  const staffTitles = new Map(input.staff.map((member) => [member.id, member.jobTitle]));

  /* Filtered period data ------------------------------------------------ */
  const sales = input.sales.filter((sale) => inRange(sale.dateSold)).sort((a, b) =>
    a.dateSold.localeCompare(b.dateSold) || a.receiptNumber - b.receiptNumber,
  );
  const expenses = input.expenses.filter((expense) => inRange(expense.datePurchased));
  const payslips = input.payslips.filter((payslip) => inRange(payslip.paidAt));
  const orders = input.orders.filter((order) => inRange(order.date));
  const opsLogs = input.opsLogs.filter((log) => inRange(log.date));
  const collections = input.collections.filter((entry) => inRange(entry.loggedAt));
  const discards = input.discards.filter((entry) => inRange(entry.loggedAt));

  const plantingRows: {
    date: string;
    crop: string;
    plastic: string;
    boxes: number;
    plants: number;
  }[] = [];
  const lossRows: { date: string; crop: string; quantity: number; reason: string; note: string }[] = [];
  for (const crop of input.crops) {
    const record = input.records[crop.id];
    if (!record) continue;
    for (const entry of record.plantingEntries) {
      if (!inRange(entry.datePlanted)) continue;
      plantingRows.push({
        date: entry.datePlanted,
        crop: crop.name,
        plastic: plasticNames.get(entry.plasticId) ?? "Standard box",
        boxes: entry.boxesPlanted,
        plants: entry.boxesPlanted * entry.plantsPerBox,
      });
    }
    for (const loss of record.lossEntries) {
      if (!inRange(loss.loggedAt)) continue;
      lossRows.push({
        date: dateOf(loss.loggedAt),
        crop: crop.name,
        quantity: loss.quantity,
        reason: loss.reasonId.replace(/^\w/, (letter) => letter.toUpperCase()),
        note: loss.note,
      });
    }
  }
  plantingRows.sort((a, b) => a.date.localeCompare(b.date));
  lossRows.sort((a, b) => a.date.localeCompare(b.date));

  const revenue = round2(sales.reduce((sum, sale) => sum + saleTotal(sale), 0));
  const cash = round2(sales.reduce((sum, sale) => sum + sale.cashAmount, 0));
  const credit = round2(sales.reduce((sum, sale) => sum + sale.creditAmount, 0));
  const boxesSold = sales.reduce((sum, sale) => sum + sale.quantity, 0);
  const approved = expenses.filter((expense) => expense.approval !== "pending");
  const pending = expenses.filter((expense) => expense.approval === "pending");
  const expenseTotal = round2(approved.reduce((sum, expense) => sum + expense.amount, 0));
  const pendingTotal = round2(pending.reduce((sum, expense) => sum + expense.amount, 0));
  const payrollTotal = round2(payslips.reduce((sum, payslip) => sum + payslip.amount, 0));
  const net = round2(revenue - expenseTotal - payrollTotal);
  const boxesPlanted = plantingRows.reduce((sum, row) => sum + row.boxes, 0);
  const plantsPlanted = plantingRows.reduce((sum, row) => sum + row.plants, 0);
  const plantsLost = lossRows.reduce((sum, row) => sum + row.quantity, 0);
  const boxesCollected = collections.reduce((sum, entry) => sum + entry.quantity, 0);
  const boxesDiscarded = discards.reduce((sum, entry) => sum + entry.quantity, 0);
  const plantsRemaining = Object.values(input.records).reduce(
    (total, record) =>
      total +
      Math.max(
        0,
        record.plantingEntries.reduce(
          (sum, entry) => sum + entry.boxesPlanted * entry.plantsPerBox,
          0,
        ) - record.lossEntries.reduce((sum, entry) => sum + entry.quantity, 0),
      ),
    0,
  );
  const orderBoxes = orders.reduce((sum, order) => sum + order.boxes, 0);

  /* Small drawing helpers ----------------------------------------------- */
  let y = 0;
  let pageNumber = 1;

  function text(
    value: string,
    x: number,
    at: number,
    options: { size?: number; bold?: boolean; color?: readonly number[]; align?: "left" | "right" } = {},
  ) {
    pdf.setFont("helvetica", options.bold ? "bold" : "normal");
    pdf.setFontSize(options.size ?? 9);
    const color = options.color ?? INK;
    pdf.setTextColor(color[0], color[1], color[2]);
    pdf.text(value, x, at, options.align ? { align: options.align } : undefined);
  }

  function fit(value: string, maxWidth: number): string {
    let out = value || "";
    if (pdf.getTextWidth(out) <= maxWidth) return out;
    while (out.length > 1 && pdf.getTextWidth(`${out}...`) > maxWidth) out = out.slice(0, -1);
    return `${out}...`;
  }

  function pageHeader() {
    pdf.setFillColor(SOFT[0], SOFT[1], SOFT[2]);
    pdf.rect(0, 0, pageWidth, 34, "F");
    text(input.farm.name || "Farm", margin, 21, { bold: true, size: 9, color: GREEN });
    text(
      `Operations report · ${dayLabel(from)} - ${dayLabel(to)}`,
      pageWidth - margin,
      21,
      { size: 8, color: MUTED, align: "right" },
    );
  }

  function newPage() {
    pdf.addPage();
    pageNumber += 1;
    pageHeader();
    y = 58;
  }

  function ensure(space: number) {
    if (y + space > bottom) newPage();
  }

  function section(title: string) {
    ensure(50);
    y += 20;
    text(title.toUpperCase(), margin, y, { bold: true, size: 10.5, color: GREEN });
    y += 7;
    pdf.setDrawColor(GREEN[0], GREEN[1], GREEN[2]);
    pdf.setLineWidth(1.2);
    pdf.line(margin, y, margin + width, y);
    pdf.setLineWidth(0.6);
    text(
      `${dayLabel(from)} - ${dayLabel(to)}`,
      pageWidth - margin,
      y - 8,
      { size: 8, color: MUTED, align: "right" },
    );
    y += 12;
  }

  function paragraph(value: string, indent = 0) {
    ensure(16);
    const lines = pdf.splitTextToSize(value, width - indent);
    for (const line of lines) {
      ensure(14);
      text(line, margin + indent, y, { size: 9 });
      y += 12;
    }
  }

  function note(value: string) {
    ensure(18);
    text(value, margin, y, { size: 8, color: MUTED });
    y += 13;
  }

  type Column = { label: string; width: number; align?: "left" | "right" };
  let tableTotal: string[] | null = null;

  function drawTable(columns: Column[], rows: string[][], empty: string) {
    const header = () => {
      ensure(28);
      pdf.setFillColor(SOFT[0], SOFT[1], SOFT[2]);
      pdf.rect(margin, y, width, 20, "F");
      let x = margin + 6;
      for (const column of columns) {
        const columnWidth = width * column.width;
        text(column.label.toUpperCase(), column.align === "right" ? x + columnWidth - 10 : x, y + 13, {
          bold: true,
          size: 7.5,
          color: GREEN,
          align: column.align,
        });
        x += columnWidth;
      }
      y += 20;
    };

    header();
    if (rows.length === 0) {
      ensure(24);
      text(empty, margin + 6, y + 14, { size: 8.5, color: MUTED });
      y += 24;
    }
    for (const row of rows) {
      if (y + 17 > bottom) {
        newPage();
        header();
      }
      let x = margin + 6;
      columns.forEach((column, index) => {
        const columnWidth = width * column.width;
        const value = fit(row[index] ?? "", columnWidth - 14);
        text(value, column.align === "right" ? x + columnWidth - 10 : x, y + 11.5, {
          size: 8,
          align: column.align,
        });
        x += columnWidth;
      });
      pdf.setDrawColor(LINE[0], LINE[1], LINE[2]);
      pdf.line(margin, y + 17, margin + width, y + 17);
      y += 17;
    }
    if (tableTotal) {
      ensure(24);
      pdf.setFillColor(SOFT[0], SOFT[1], SOFT[2]);
      pdf.rect(margin, y, width, 22, "F");
      let x = margin + 6;
      columns.forEach((column, index) => {
        const columnWidth = width * column.width;
        const value = fit(tableTotal?.[index] ?? "", columnWidth - 14);
        text(value, column.align === "right" ? x + columnWidth - 10 : x, y + 14, {
          bold: true,
          size: 8,
          color: GREEN,
          align: column.align,
        });
        x += columnWidth;
      });
      y += 22;
      tableTotal = null;
    }
    y += 6;
  }

  /* Cover band ---------------------------------------------------------- */
  pdf.setFillColor(GREEN[0], GREEN[1], GREEN[2]);
  pdf.rect(0, 0, pageWidth, 132, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(21);
  pdf.text(input.farm.name || "Farm", margin, 48);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(216, 231, 205);
  pdf.text(input.farm.details || "Farm operations", margin, 66);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  pdf.text("OPERATIONS REPORT", pageWidth - margin, 48, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`${dayLabel(from)} - ${dayLabel(to)}`, pageWidth - margin, 66, { align: "right" });
  pdf.setFontSize(8.5);
  pdf.text(
    `${count(Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1)} calendar days · ${input.branches.length} branch${input.branches.length === 1 ? "" : "es"}`,
    pageWidth - margin,
    82,
    { align: "right" },
  );
  pdf.setDrawColor(94, 126, 92);
  pdf.line(margin, 100, pageWidth - margin, 100);
  pdf.setFontSize(8);
  pdf.text(
    `Generated ${new Date().toLocaleString()} · Prepared by Founder/Owner (admin)`,
    margin,
    117,
  );

  y = 158;
  section("1. Executive summary");

  const kpis: [string, string, string][] = [
    ["Sales revenue", money(revenue), `${sales.length} invoices`],
    ["Cash collected", money(cash), credit > 0 ? `${money(credit)} on credit` : "All paid in full"],
    ["Operating expenses", money(expenseTotal), pending.length ? `${pending.length} awaiting review` : "All reviewed"],
    ["Payroll released", money(payrollTotal), `${payslips.length} payslips`],
    ["Net position", money(net), "Revenue − expenses − payroll"],
    ["Boxes sold", count(boxesSold), `${count(orderBoxes)} boxes on order`],
    ["Plants in production", count(plantsRemaining), `${count(plantsPlanted)} planted in period`],
    ["Boxes in stock movement", count(boxesCollected - boxesDiscarded), `${count(boxesCollected)} collected`],
  ];

  const boxWidth = (width - 3 * 10) / 4;
  for (let row = 0; row < 2; row += 1) {
    ensure(64);
    const rowY = y;
    for (let column = 0; column < 4; column += 1) {
      const [label, value, sub] = kpis[row * 4 + column];
      const x = margin + column * (boxWidth + 10);
      pdf.setDrawColor(LINE[0], LINE[1], LINE[2]);
      pdf.setFillColor(250, 249, 244);
      pdf.roundedRect(x, rowY, boxWidth, 56, 6, 6, "FD");
      text(label.toUpperCase(), x + 9, rowY + 16, { size: 6.8, bold: true, color: MUTED });
      text(fit(value, boxWidth - 18), x + 9, rowY + 34, { size: 12.5, bold: true, color: GREEN });
      text(fit(sub, boxWidth - 18), x + 9, rowY + 47, { size: 7, color: MUTED });
    }
    y += 66;
  }

  paragraph(
    `${sales.length} sale${sales.length === 1 ? "" : "s"} brought in ${money(revenue)} between ${dayLabel(from)} and ${dayLabel(to)}. Approved costs used ${money(expenseTotal)} and payroll released ${money(payrollTotal)}, leaving a net position of ${money(net)}. ${pending.length ? `${pending.length} expense claim${pending.length === 1 ? "" : "s"} worth ${money(pendingTotal)} still await owner review. ` : ""}Production logged ${count(plantsPlanted)} plants from ${count(boxesPlanted)} boxes, with ${count(plantsLost)} plants lost.`,
  );

  /* Sales --------------------------------------------------------------- */
  section("2. Sales & revenue");
  const receipts = new Set(sales.map((sale) => sale.receiptNumber)).size;
  const salesByBranch = new Map<string, { total: number; cash: number; count: number }>();
  for (const sale of sales) {
    const entry = salesByBranch.get(sale.branchId) ?? { total: 0, cash: 0, count: 0 };
    entry.total = round2(entry.total + saleTotal(sale));
    entry.cash = round2(entry.cash + sale.cashAmount);
    entry.count += 1;
    salesByBranch.set(sale.branchId, entry);
  }
  const branchLines = [...salesByBranch.entries()]
    .map(
      ([branchId, entry]) =>
        `${branchNames.get(branchId) ?? "Unassigned"}: ${money(entry.total)} from ${entry.count} invoice${entry.count === 1 ? "" : "s"}`,
    )
    .sort();
  note(
    `${count(receipts)} receipt${receipts === 1 ? "" : "s"} · ${count(boxesSold)} boxes · ${money(revenue)} invoiced · ${money(cash)} paid · ${money(credit)} outstanding`,
  );
  if (branchLines.length > 1) branchLines.forEach((line) => paragraph(line, 6));

  tableTotal = ["", "", "", "TOTAL", count(boxesSold), money(revenue), money(credit), ""];
  drawTable(
    [
      { label: "Date", width: 0.11 },
      { label: "Receipt", width: 0.11 },
      { label: "Customer", width: 0.22 },
      { label: "Crop", width: 0.14 },
      { label: "Boxes", width: 0.08, align: "right" },
      { label: "Total", width: 0.13, align: "right" },
      { label: "Balance", width: 0.12, align: "right" },
      { label: "Branch", width: 0.09 },
    ],
    sales.map((sale) => [
      dayLabel(sale.dateSold),
      `#REC-${sale.receiptNumber}`,
      sale.customerName || "Walk-in",
      cropNames.get(sale.cropId) ?? "Crop",
      count(sale.quantity),
      money(saleTotal(sale)),
      money(sale.creditAmount),
      branchNames.get(sale.branchId) ?? "—",
    ]),
    "No sales were recorded in this period.",
  );

  /* Expenses ------------------------------------------------------------ */
  section("3. Expenses & wallet spend");
  const byCategory = new Map<string, { total: number; entries: number }>();
  for (const expense of expenses) {
    const entry = byCategory.get(expense.category) ?? { total: 0, entries: 0 };
    entry.total = round2(entry.total + expense.amount);
    entry.entries += 1;
    byCategory.set(expense.category, entry);
  }
  const categoryRows = [...byCategory.entries()].sort((a, b) => b[1].total - a[1].total);
  note(
    `${expenses.length} claim${expenses.length === 1 ? "" : "s"} · ${money(expenseTotal)} approved · ${money(pendingTotal)} pending owner review`,
  );
  tableTotal = ["", "", money(expenseTotal)];
  drawTable(
    [
      { label: "Category", width: 0.62 },
      { label: "Entries", width: 0.18, align: "right" },
      { label: "Amount", width: 0.2, align: "right" },
    ],
    categoryRows.map(([category, entry]) => [category, count(entry.entries), money(entry.total)]),
    "No expenses were recorded in this period.",
  );

  const walletLabel: Record<string, string> = {
    salaries: "Salaries",
    reserve: "Reserve",
    planting: "Planting",
  };
  tableTotal = ["", "", "", "", "", "TOTAL", money(round2(expenseTotal + pendingTotal))];
  drawTable(
    [
      { label: "Date", width: 0.11 },
      { label: "Category", width: 0.2 },
      { label: "Item", width: 0.22 },
      { label: "Wallet", width: 0.11 },
      { label: "Paid by", width: 0.13 },
      { label: "Status", width: 0.1 },
      { label: "Amount", width: 0.13, align: "right" },
    ],
    [...expenses]
      .sort((a, b) => a.datePurchased.localeCompare(b.datePurchased))
      .map((expense) => [
        dayLabel(expense.datePurchased),
        expense.category,
        expense.item || expense.notes || "—",
        walletLabel[expense.walletId] ?? expense.walletId,
        expense.submittedBy || "Admin",
        expense.approval === "pending" ? "Pending" : "Approved",
        money(expense.amount),
      ]),
    "No expense claims in this period.",
  );

  /* Payroll ------------------------------------------------------------- */
  section("4. Payroll released");
  const salaryTotal = round2(
    payslips.filter((payslip) => payslip.kind === "salary").reduce((sum, p) => sum + p.amount, 0),
  );
  const bonusTotal = round2(
    payslips.filter((payslip) => payslip.kind === "bonus").reduce((sum, p) => sum + p.amount, 0),
  );
  note(
    `${payslips.length} payment${payslips.length === 1 ? "" : "s"} · salaries ${money(salaryTotal)} · bonuses ${money(bonusTotal)}`,
  );
  tableTotal = ["", "", "", "TOTAL", money(payrollTotal)];
  drawTable(
    [
      { label: "Paid on", width: 0.14 },
      { label: "Staff", width: 0.26 },
      { label: "Role", width: 0.24 },
      { label: "Period / type", width: 0.22 },
      { label: "Amount", width: 0.14, align: "right" },
    ],
    payslips
      .slice()
      .sort((a, b) => a.paidAt.localeCompare(b.paidAt))
      .map((payslip) => [
        dayLabel(payslip.paidAt),
        payslip.staffName,
        shortName(staffTitles.get(payslip.staffId) ?? payslip.jobTitle) || "—",
        payslip.kind === "bonus" ? payslip.label : formatMonth(payslip.month),
        money(payslip.amount),
      ]),
    "No salaries or bonuses were released in this period.",
  );

  /* Production ---------------------------------------------------------- */
  section("5. Production & inventory");
  note(
    `${plantingRows.length} planting batch${plantingRows.length === 1 ? "" : "es"} · ${count(boxesPlanted)} boxes planted · ${count(plantsPlanted)} plants · ${count(plantsLost)} plants lost · ${count(plantsRemaining)} currently standing`,
  );
  tableTotal = ["", "TOTAL", count(boxesPlanted), count(plantsPlanted)];
  drawTable(
    [
      { label: "Planted", width: 0.2 },
      { label: "Crop", width: 0.32 },
      { label: "Box type", width: 0.28 },
      { label: "Boxes", width: 0.1, align: "right" },
      { label: "Plants", width: 0.1, align: "right" },
    ],
    plantingRows.map((row) => [dayLabel(row.date), row.crop, row.plastic, count(row.boxes), count(row.plants)]),
    "No planting batches were logged in this period.",
  );

  if (lossRows.length > 0) {
    tableTotal = ["", "TOTAL LOST", count(plantsLost)];
    drawTable(
      [
        { label: "Logged", width: 0.16 },
        { label: "Crop", width: 0.3 },
        { label: "Reason", width: 0.22 },
        { label: "Note", width: 0.22 },
        { label: "Plants", width: 0.1, align: "right" },
      ],
      lossRows.map((row) => [
        dayLabel(row.date),
        row.crop,
        row.reason,
        row.note || "—",
        count(row.quantity),
      ]),
      "No plant losses in this period.",
    );
  }

  const movementRows = [
    ...collections.map((entry) => [
      dayLabel(entry.loggedAt),
      "Boxes collected",
      plasticNames.get(entry.plasticId) ?? "Standard box",
      `+${count(entry.quantity)}`,
    ]),
    ...discards.map((entry) => [
      dayLabel(entry.loggedAt),
      "Boxes discarded",
      plasticNames.get(entry.plasticId) ?? "Standard box",
      `-${count(entry.quantity)}`,
    ]),
  ].sort((a, b) => a[0].localeCompare(b[0]));
  if (movementRows.length > 0) {
    tableTotal = ["", "NET MOVEMENT", "", `${boxesCollected - boxesDiscarded >= 0 ? "+" : ""}${count(boxesCollected - boxesDiscarded)}`];
    drawTable(
      [
        { label: "Date", width: 0.2 },
        { label: "Movement", width: 0.4 },
        { label: "Box type", width: 0.28 },
        { label: "Boxes", width: 0.12, align: "right" },
      ],
      movementRows,
      "No inventory movement in this period.",
    );
  }

  /* Orders & logs ------------------------------------------------------- */
  section("6. Customer orders & field logs");
  note(
    `${orders.length} order${orders.length === 1 ? "" : "s"} (${count(orderBoxes)} boxes) · ${opsLogs.length} field log${opsLogs.length === 1 ? "" : "s"}`,
  );
  tableTotal = ["", "", "TOTAL", count(orderBoxes), ""];
  drawTable(
    [
      { label: "Date", width: 0.14 },
      { label: "Customer", width: 0.28 },
      { label: "Phone", width: 0.16 },
      { label: "Crop", width: 0.2 },
      { label: "Boxes", width: 0.1, align: "right" },
      { label: "Taken by", width: 0.12 },
    ],
    orders
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((order) => [
        dayLabel(order.date),
        order.customerName,
        order.phone || "—",
        cropNames.get(order.cropId) ?? "—",
        count(order.boxes),
        order.loggedBy || "—",
      ]),
    "No customer orders were logged in this period.",
  );

  drawTable(
    [
      { label: "Date", width: 0.14 },
      { label: "Type", width: 0.16 },
      { label: "Title", width: 0.38 },
      { label: "Details", width: 0.22 },
      { label: "By", width: 0.1 },
    ],
    opsLogs
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((log) => [
        dayLabel(log.date),
        log.kind === "crop" ? "Crop health" : log.kind === "sorting" ? "Sorting" : "Training",
        log.title,
        log.details || "—",
        log.loggedBy || "—",
      ]),
    "No crop, sorting or training logs in this period.",
  );

  /* Branch comparison --------------------------------------------------- */
  if (input.branches.length > 1) {
    section("7. Branch performance");
    tableTotal = ["", money(revenue), money(cash), money(credit), money(expenseTotal), money(net)];
    drawTable(
      [
        { label: "Branch", width: 0.28 },
        { label: "Sales", width: 0.17, align: "right" },
        { label: "Cash", width: 0.17, align: "right" },
        { label: "Credit", width: 0.14, align: "right" },
        { label: "Expenses", width: 0.14, align: "right" },
        { label: "Net", width: 0.1, align: "right" },
      ],
      input.branches.map((branch) => {
        const branchSales = sales.filter((sale) => sale.branchId === branch.id);
        const branchExpenses = approved.filter((expense) => expense.branchId === branch.id);
        const total = round2(branchSales.reduce((sum, sale) => sum + saleTotal(sale), 0));
        const branchCash = round2(branchSales.reduce((sum, sale) => sum + sale.cashAmount, 0));
        const branchCredit = round2(branchSales.reduce((sum, sale) => sum + sale.creditAmount, 0));
        const branchSpend = round2(branchExpenses.reduce((sum, expense) => sum + expense.amount, 0));
        return [
          branch.name,
          money(total),
          money(branchCash),
          money(branchCredit),
          money(branchSpend),
          money(round2(total - branchSpend)),
        ];
      }),
      "No branches configured.",
    );
  }

  section("Report notes");
  paragraph(
    "Figures cover entries dated inside the selected period on this device after the latest team sync. Sales revenue is the invoice total after discount and VAT; credit is still outstanding. Operating expenses exclude claims waiting for owner review; payroll is money actually released from the salary wallet. Inventory movement counts boxes collected and discarded in the period, while plants standing is the current position across all planting and loss records.",
  );
  note(`Prepared for ${input.farm.name || "the farm"} · generated with the farm tracker.`);

  /* Footers ------------------------------------------------------------- */
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(LINE[0], LINE[1], LINE[2]);
    pdf.line(margin, pageHeight - 46, pageWidth - margin, pageHeight - 46);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    pdf.text(
      `${input.farm.name || "Farm"} · ${dayLabel(from)} - ${dayLabel(to)}`,
      margin,
      pageHeight - 32,
    );
    pdf.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 32, { align: "right" });
  }
  void pageNumber;

  return { pdf, pages };
}

/** Build the period report on this device and download it as a PDF. */
export async function downloadPeriodReportPdf(input: ReportInput): Promise<void> {
  const { pdf } = await buildPeriodReportPdf(input);
  pdf.save(reportFileName(input));
}
