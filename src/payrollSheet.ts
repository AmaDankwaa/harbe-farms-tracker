import { formatCurrency } from "./types";

/** One line of the all-staff payroll sheet. */
export type PayrollSheetRow = {
  staffId: string;
  name: string;
  jobTitle: string;
  branch: string;
  joinedLabel: string;
  monthlySalary: number;
  /** Approved, Pending, or No figure. */
  status: string;
  /** Pay released this month, or null when nothing is due yet. */
  thisMonth: number | null;
};

export type PayrollSheetData = {
  farmName: string;
  farmDetails: string;
  generatedLabel: string;
  /** YYYY-MM of the payroll month shown. */
  monthKey: string;
  monthLabel: string;
  rows: PayrollSheetRow[];
  approvedTotal: number;
  pendingTotal: number;
  monthTotal: number;
};

export function payrollSheetFileName(data: PayrollSheetData): string {
  return `payroll-sheet-${data.monthKey || "all-staff"}`;
}

const W = 1180;
const SCALE = 2;
const PAD = 48;
const ROW_HEIGHT = 38;

const INK = "#1d2a1f";
const MUTED = "#74806f";
const LINE = "#e4dece";
const GREEN = "#17351f";
const TINT = "#eef3e8";

type Column = {
  key: keyof PayrollSheetRow;
  label: string;
  x: number;
  align: "left" | "right";
};

const COLUMNS: Column[] = [
  { key: "staffId", label: "STAFF ID", x: PAD, align: "left" },
  { key: "name", label: "NAME", x: PAD + 92, align: "left" },
  { key: "jobTitle", label: "JOB TITLE", x: PAD + 252, align: "left" },
  { key: "branch", label: "BRANCH", x: PAD + 452, align: "left" },
  { key: "joinedLabel", label: "JOINED", x: PAD + 602, align: "left" },
  { key: "monthlySalary", label: "MONTHLY PAY", x: PAD + 742, align: "right" },
  { key: "status", label: "STATUS", x: PAD + 800, align: "left" },
  { key: "thisMonth", label: "THIS MONTH", x: W - PAD, align: "right" },
];

function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: number,
): void {
  ctx.font = `${weight} ${size}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function cellValue(row: PayrollSheetRow, key: keyof PayrollSheetRow): string {
  if (key === "monthlySalary") return row.monthlySalary > 0 ? formatCurrency(row.monthlySalary) : "—";
  if (key === "thisMonth") return row.thisMonth == null ? "—" : formatCurrency(row.thisMonth);
  return String(row[key] ?? "");
}

/**
 * Draws the all-staff payroll sheet on a canvas so it can be saved as an image
 * or wrapped into a PDF. One page, one row per staff member.
 */
export function renderPayrollSheetImage(data: PayrollSheetData): HTMLCanvasElement {
  const rows = data.rows.length > 0 ? data.rows : [];
  const tableTop = 176;
  const headerHeight = 40;
  const bodyHeight = Math.max(1, rows.length) * ROW_HEIGHT;
  const totalsTop = tableTop + headerHeight + bodyHeight + 32;
  const height = totalsTop + 158;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.scale(SCALE, SCALE);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, height);

  // Header band
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, W, 128);
  ctx.fillStyle = "#ffffff";
  setFont(ctx, 24, 700);
  ctx.textAlign = "left";
  ctx.fillText(fitText(ctx, data.farmName || "Farm", 560), PAD, 60);
  setFont(ctx, 11, 400);
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.fillText(fitText(ctx, data.farmDetails || "Payroll sheet", 560), PAD, 82);

  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  setFont(ctx, 20, 700);
  ctx.fillText("PAYROLL SHEET", W - PAD, 58);
  setFont(ctx, 11, 400);
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.fillText(`${data.monthLabel} · ${data.rows.length} staff`, W - PAD, 80);

  // Sub-heading row
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 10, 600);
  ctx.fillText("ALL EMPLOYEE DETAILS & APPROVED MONTHLY SALARY", PAD, 154);
  ctx.textAlign = "right";
  ctx.fillText(`Generated ${data.generatedLabel}`, W - PAD, 154);

  // Table head
  ctx.fillStyle = TINT;
  ctx.fillRect(PAD, tableTop, W - PAD * 2, headerHeight);
  ctx.fillStyle = GREEN;
  setFont(ctx, 9, 700);
  for (const column of COLUMNS) {
    ctx.textAlign = column.align;
    ctx.fillText(column.label, column.x, tableTop + 25);
  }

  // Rows
  let y = tableTop + headerHeight;
  if (rows.length === 0) {
    setFont(ctx, 11, 400);
    ctx.fillStyle = MUTED;
    ctx.textAlign = "left";
    ctx.fillText("No staff on the payroll yet.", PAD, y + 26);
    y += ROW_HEIGHT;
  }
  rows.forEach((row, index) => {
    if (index % 2 === 1) {
      ctx.fillStyle = "#faf8f2";
      ctx.fillRect(PAD, y, W - PAD * 2, ROW_HEIGHT);
    }
    COLUMNS.forEach((column, columnIndex) => {
      const next = COLUMNS[columnIndex + 1];
      const maxWidth = next
        ? next.x - column.x - 18
        : column.x - (columnIndex === 0 ? 0 : COLUMNS[columnIndex - 1].x) - 18;
      const text = fitText(ctx, cellValue(row, column.key), Math.max(40, maxWidth));
      ctx.textAlign = column.align;
      if (column.key === "status") {
        const pending = row.status === "Pending";
        const none = row.status === "No figure";
        ctx.fillStyle = none ? MUTED : pending ? "#8a5b12" : "#2c6a3d";
        setFont(ctx, 9, 700);
      } else if (column.key === "monthlySalary") {
        ctx.fillStyle = INK;
        setFont(ctx, 11, 700);
        ctx.textAlign = "right";
      } else {
        ctx.fillStyle = INK;
        setFont(ctx, 11, 400);
      }
      ctx.fillText(text, column.x, y + 24);
    });
    ctx.fillStyle = LINE;
    ctx.fillRect(PAD, y + ROW_HEIGHT - 1, W - PAD * 2, 1);
    y += ROW_HEIGHT;
  });

  // Totals
  const totals: [string, number][] = [
    ["Approved monthly payroll", data.approvedTotal],
    ["Awaiting admin approval", data.pendingTotal],
    [`Released for ${data.monthLabel}`, data.monthTotal],
  ];
  let totalY = totalsTop;
  totals.forEach(([label, value], index) => {
    const strong = index === 0;
    setFont(ctx, strong ? 12 : 11, strong ? 700 : 400);
    ctx.textAlign = "left";
    ctx.fillStyle = strong ? INK : MUTED;
    ctx.fillText(label, PAD, totalY + 18);
    setFont(ctx, strong ? 13 : 11, 700);
    ctx.textAlign = "right";
    ctx.fillStyle = strong ? GREEN : INK;
    ctx.fillText(formatCurrency(value), W - PAD, totalY + 18);
    ctx.fillStyle = LINE;
    ctx.fillRect(PAD, totalY + 30, W - PAD * 2, 1);
    totalY += 38;
  });

  // Footer
  setFont(ctx, 9, 400);
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  const notes = [
    "Monthly pay is the real cedi figure admin approved from the master plan for each job title.",
    "Pending figures are left out of the payroll until admin approves them.",
    "When the salaries wallet holds less than the approved payroll, the month is shared out in proportion.",
  ];
  notes.forEach((note, index) => {
    ctx.fillText(fitText(ctx, note, W - PAD * 2), PAD, totalY + 24 + index * 14);
  });

  return canvas;
}
