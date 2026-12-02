import {
  formatPlantedDate,
  poultryBirdSaleTotal,
  poultryCapitalOutstanding,
  poultryCapitalSummary,
  poultryEggs,
  poultrySaleTotal,
  poultrySalesSummary,
  round2,
  type FarmProfile,
  type PoultryBatch,
  type PoultryBirdSale,
  type PoultryCapital,
  type PoultryExpense,
  type PoultryLocation,
  type PoultryLogEntry,
  type PoultrySale,
} from "./types";

/** Detailed poultry report for any date range, printed to a PDF. */

export type PoultryReportInput = {
  from: string;
  to: string;
  farm: FarmProfile;
  location: PoultryLocation;
  sales: PoultrySale[];
  birdSales: PoultryBirdSale[];
  logs: PoultryLogEntry[];
  expenses: PoultryExpense[];
  capital: PoultryCapital[];
  batches: PoultryBatch[];
};

const GREEN = [23, 53, 31] as const;
const MUTED = [116, 128, 111] as const;
const INK = [29, 42, 31] as const;
const LINE = [228, 222, 206] as const;

function money(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const [whole, cents] = Math.abs(safe).toFixed(2).split(".");
  return `${safe < 0 ? "-" : ""}GHS ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
}

function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function inRange(value: string, from: string, to: string): boolean {
  const day = (value || "").slice(0, 10);
  return Boolean(day) && day >= from && day <= to;
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "poultry"
  );
}

export function poultryReportFileName(input: Pick<PoultryReportInput, "location" | "from" | "to">) {
  return `${slug(input.location.name)}-poultry-report-${input.from}-to-${input.to}.pdf`;
}

export async function buildPoultryReportPdf(input: PoultryReportInput) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 40;
  const width = pageWidth - margin * 2;
  const bottom = pageHeight - 64;
  let y = margin;

  const sales = input.sales.filter((sale) => inRange(sale.dateSold, input.from, input.to));
  const birdSales = input.birdSales.filter((sale) => inRange(sale.dateSold, input.from, input.to));
  const logs = input.logs.filter((entry) => inRange(entry.date, input.from, input.to));
  const expenses = input.expenses.filter((expense) =>
    inRange(expense.datePurchased, input.from, input.to),
  );
  const summary = poultrySalesSummary(sales);
  const birdTotal = round2(birdSales.reduce((sum, sale) => sum + poultryBirdSaleTotal(sale), 0));
  const expenseTotal = round2(expenses.reduce((sum, expense) => sum + expense.amount, 0));
  const birdsLost = logs
    .filter((entry) => entry.kind === "mortality")
    .reduce((total, entry) => total + entry.count, 0);
  const eggsDamaged = logs
    .filter((entry) => entry.kind === "damaged-eggs")
    .reduce((total, entry) => total + entry.count, 0);
  const capitalSummary = poultryCapitalSummary(input.capital, input.expenses);
  const revenue = round2(summary.totalSales + birdTotal);

  function newPage() {
    pdf.addPage();
    y = margin;
  }

  function ensure(height: number) {
    if (y + height > bottom) newPage();
  }

  function heading(text: string) {
    ensure(34);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(...GREEN);
    pdf.text(text, margin, y);
    y += 8;
    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(1);
    pdf.line(margin, y, margin + width, y);
    y += 16;
  }

  function paragraph(text: string, size = 9, color: readonly [number, number, number] = MUTED) {
    ensure(size + 8);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(text, margin, y);
    y += size + 6;
  }

  function statGrid(items: { label: string; value: string; note?: string }[]) {
    const columns = 3;
    const cardWidth = (width - 16) / columns;
    items.forEach((item, index) => {
      if (index % columns === 0) ensure(62);
      const x = margin + (index % columns) * (cardWidth + 8);
      const top = y;
      pdf.setFillColor(247, 245, 238);
      pdf.roundedRect(x, top, cardWidth, 54, 5, 5, "F");
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...MUTED);
      pdf.text(item.label.toUpperCase(), x + 10, top + 16);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14);
      pdf.setTextColor(...INK);
      pdf.text(item.value, x + 10, top + 34);
      if (item.note) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        pdf.setTextColor(...MUTED);
        pdf.text(item.note, x + 10, top + 46);
      }
      if (index % columns === columns - 1 || index === items.length - 1) y = top + 62;
    });
  }

  type Column = { label: string; width: number; align?: "right" };
  function table(headers: Column[], rows: string[][], empty: string) {
    ensure(28);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(...MUTED);
    let x = margin;
    for (const header of headers) {
      pdf.text(
        header.label.toUpperCase(),
        header.align === "right" ? x + header.width - 4 : x,
        y,
        header.align === "right" ? { align: "right" } : undefined,
      );
      x += header.width;
    }
    y += 8;
    pdf.setDrawColor(...LINE);
    pdf.line(margin, y, margin + width, y);
    y += 12;

    if (rows.length === 0) {
      paragraph(empty);
      return;
    }

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    for (const row of rows) {
      ensure(18);
      x = margin;
      pdf.setTextColor(...INK);
      row.forEach((cell, index) => {
        const column = headers[index];
        pdf.text(
          cell,
          column.align === "right" ? x + column.width - 4 : x,
          y,
          column.align === "right" ? { align: "right" } : undefined,
        );
        x += column.width;
      });
      y += 14;
      pdf.setDrawColor(240, 237, 229);
      pdf.line(margin, y - 4, margin + width, y - 4);
    }
    y += 6;
  }

  /* Cover ---------------------------------------------------------------- */
  pdf.setFillColor(...GREEN);
  pdf.rect(0, 0, pageWidth, 116, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.setTextColor(255, 255, 255);
  pdf.text(input.farm.name || "Farm", margin, 52);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`Poultry report · ${input.location.name}`, margin, 72);
  pdf.setFontSize(9);
  pdf.text(`${formatPlantedDate(input.from)} – ${formatPlantedDate(input.to)}`, margin, 90);
  y = 146;

  heading("Period summary");
  statGrid([
    { label: "Egg sales", value: money(summary.totalSales), note: `${count(summary.count)} receipts` },
    { label: "Cash collected", value: money(summary.totalCash) },
    { label: "Credit outstanding", value: money(summary.totalCredit) },
    { label: "Crates sold", value: count(summary.crates) },
    { label: "Eggs sold", value: count(summary.eggs) },
    { label: "Bird sales", value: money(birdTotal), note: `${count(birdSales.length)} receipts` },
    { label: "Poultry expenses", value: money(expenseTotal) },
    { label: "Net position", value: money(round2(revenue - expenseTotal)), note: "Sales − expenses" },
    { label: "Birds lost", value: count(birdsLost), note: `${count(eggsDamaged)} eggs damaged` },
  ]);

  heading("Batches");
  table(
    [
      { label: "Batch", width: 150 },
      { label: "Breed", width: 120 },
      { label: "Hatch date", width: 90 },
      { label: "Birds placed", width: 90, align: "right" },
      { label: "Birds sold", width: 70, align: "right" },
    ],
    input.batches.map((batch) => [
      batch.name,
      batch.breed,
      batch.hatchDate ? formatPlantedDate(batch.hatchDate) : "—",
      count(batch.birds),
      count(
        birdSales
          .filter((sale) => sale.batch === batch.name)
          .reduce((total, sale) => total + sale.birds, 0),
      ),
    ]),
    "No batches recorded.",
  );

  heading("Egg sales");
  table(
    [
      { label: "Date", width: 78 },
      { label: "Customer", width: 150 },
      { label: "Batch", width: 92 },
      { label: "Crates", width: 48, align: "right" },
      { label: "Eggs", width: 48, align: "right" },
      { label: "Total", width: 96, align: "right" },
      { label: "Due", width: 74, align: "right" },
    ],
    sales.map((sale) => [
      formatPlantedDate(sale.dateSold),
      sale.customerName || "Walk-in",
      sale.batch || "—",
      count(sale.crates),
      count(poultryEggs(sale)),
      money(poultrySaleTotal(sale)),
      money(sale.creditAmount),
    ]),
    "No egg sales in this period.",
  );

  heading("Bird sales");
  table(
    [
      { label: "Date", width: 80 },
      { label: "Customer", width: 180 },
      { label: "Batch", width: 100 },
      { label: "Birds", width: 60, align: "right" },
      { label: "Total", width: 100, align: "right" },
    ],
    birdSales.map((sale) => [
      formatPlantedDate(sale.dateSold),
      sale.customerName || "Walk-in",
      sale.batch || "—",
      count(sale.birds),
      money(poultryBirdSaleTotal(sale)),
    ]),
    "No bird sales in this period.",
  );

  heading("Expenses");
  table(
    [
      { label: "Date", width: 80 },
      { label: "Item", width: 150 },
      { label: "Batch", width: 100 },
      { label: "Notes", width: 130 },
      { label: "Amount", width: 100, align: "right" },
    ],
    expenses.map((expense) => [
      formatPlantedDate(expense.datePurchased),
      expense.item,
      expense.batch || "—",
      expense.notes || "—",
      money(expense.amount),
    ]),
    "No poultry expenses in this period.",
  );

  heading("Investments & loans");
  paragraph(
    `Owner investment ${money(capitalSummary.invested)} · Loans ${money(capitalSummary.loaned)} · Repaid ${money(capitalSummary.repaid)} · Still owed ${money(capitalSummary.outstanding)}`,
    9,
    INK,
  );
  table(
    [
      { label: "Name", width: 140 },
      { label: "Kind", width: 90 },
      { label: "Purpose", width: 180 },
      { label: "Amount", width: 90, align: "right" },
      { label: "Outstanding", width: 86, align: "right" },
    ],
    input.capital.map((entry) => [
      entry.name,
      entry.kind === "loan" ? "Loan" : "Investment",
      entry.purpose || "—",
      money(entry.amount),
      entry.kind === "loan" ? money(poultryCapitalOutstanding(entry, input.expenses)) : "—",
    ]),
    "No owner capital or loans recorded.",
  );

  heading("Customers");
  const customers = new Map<string, { name: string; crates: number; total: number; credit: number }>();
  for (const sale of sales) {
    const key = `${sale.customerName.trim().toLowerCase()}||${sale.customerContact.trim().toLowerCase()}`;
    const entry =
      customers.get(key) ?? {
        name: sale.customerName.trim() || "Walk-in customer",
        crates: 0,
        total: 0,
        credit: 0,
      };
    entry.crates += sale.crates;
    entry.total = round2(entry.total + poultrySaleTotal(sale));
    entry.credit = round2(entry.credit + sale.creditAmount);
    customers.set(key, entry);
  }
  table(
    [
      { label: "Customer", width: 240 },
      { label: "Crates", width: 80, align: "right" },
      { label: "Purchases", width: 110, align: "right" },
      { label: "Credit due", width: 110, align: "right" },
    ],
    [...customers.values()]
      .sort((a, b) => b.total - a.total)
      .map((customer) => [
        customer.name,
        count(customer.crates),
        money(customer.total),
        money(customer.credit),
      ]),
    "No customers in this period.",
  );

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(...MUTED);
    pdf.text(
      `${input.farm.name} · ${input.location.name} · poultry report ${input.from} to ${input.to}`,
      margin,
      pageHeight - 30,
    );
    pdf.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 30, {
      align: "right",
    });
  }

  return pdf;
}

export async function downloadPoultryReportPdf(input: PoultryReportInput): Promise<void> {
  const pdf = await buildPoultryReportPdf(input);
  pdf.save(poultryReportFileName(input));
}
