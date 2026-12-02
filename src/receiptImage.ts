import { formatCurrency, type PaymentStatus } from "./types";

export type ReceiptImageData = {
  farmName: string;
  farmDetails: string;
  logo: string | null;
  receiptNumber: string;
  dateLabel: string;
  customer: string;
  cropName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  discount: number;
  vatRate: number;
  vat: number;
  cash: number;
  credit: number;
  total: number;
  status: PaymentStatus;
  statusLabel: string;
};

const W = 720;
const SCALE = 2;
const PAD = 44;

const INK = "#1d2a1f";
const MUTED = "#74806f";
const LINE = "#e4dece";
const GREEN = "#17351f";
const GREEN_TINT = "#eef3e8";

const STATUS_COLORS: Record<PaymentStatus, { background: string; text: string }> = {
  paid: { background: "#e7efe0", text: "#2c6a3d" },
  partial: { background: "#fdf0d5", text: "#8a5b12" },
  credit: { background: "#f8e3e1", text: "#98332f" },
};

function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: number,
  serif = false,
): void {
  const family = serif
    ? 'Georgia, "Times New Roman", serif'
    : '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.font = `${weight} ${size}px ${family}`;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}…`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  let cursor = y;
  let lines = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      lines += 1;
      if (lines >= maxLines) return cursor;
      line = word;
      cursor += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, cursor);
  }
  return cursor;
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "F";
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawContained(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  if (!image.width || !image.height) return;
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.drawImage(
    image,
    x + (width - drawWidth) / 2,
    y + (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

type HeaderData = {
  farmName: string;
  farmDetails: string;
  logo: string | null;
  documentLabel: string;
  reference: string;
  metaLabel: string;
};

async function drawHeader(ctx: CanvasRenderingContext2D, data: HeaderData): Promise<void> {
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, W, 168);

  const logo = data.logo ? await loadImage(data.logo) : null;
  const logoSize = 88;
  const logoX = PAD;
  const logoY = 36;
  ctx.save();
  roundedRect(ctx, logoX, logoY, logoSize, logoSize, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();
  if (logo) {
    drawContained(ctx, logo, logoX + 8, logoY + 8, logoSize - 16, logoSize - 16);
  } else {
    ctx.fillStyle = "#2c6a3d";
    ctx.beginPath();
    ctx.arc(logoX + logoSize / 2, logoY + logoSize / 2, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 22, 700);
    ctx.fillText(initials(data.farmName), logoX + logoSize / 2, logoY + logoSize / 2 + 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  setFont(ctx, 25, 600, true);
  ctx.fillText(truncate(ctx, data.farmName || "Farm", 260), 152, 74);
  ctx.fillStyle = "#c9dcc2";
  setFont(ctx, 13, 400);
  wrapText(ctx, data.farmDetails || "Fresh produce", 152, 97, 260, 17, 2);

  ctx.textAlign = "right";
  ctx.fillStyle = "#a9c6a0";
  setFont(ctx, 10, 700);
  ctx.fillText(data.documentLabel, W - PAD, 52);
  ctx.fillStyle = "#ffffff";
  setFont(ctx, 21, 700);
  ctx.fillText(data.reference, W - PAD, 80);
  ctx.fillStyle = "#c9dcc2";
  setFont(ctx, 12, 400);
  ctx.fillText(data.metaLabel, W - PAD, 102);
}

function drawPaper(ctx: CanvasRenderingContext2D, height: number): void {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, W, height);
  ctx.strokeStyle = "#e4dece";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, W - 1, height - 1);
}

function drawTableHead(
  ctx: CanvasRenderingContext2D,
  top: number,
  firstLabel: string,
  extraLabels: { label: string; x: number }[],
): void {
  ctx.fillStyle = GREEN_TINT;
  roundedRect(ctx, PAD, top, W - PAD * 2, 40, 8);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 9.5, 700);
  ctx.fillText(firstLabel, PAD + 16, top + 25);
  ctx.textAlign = "right";
  for (const column of extraLabels) {
    ctx.fillText(column.label, column.x, top + 25);
  }
}

const TOTAL_VALUE_X = W - PAD;

function drawTotals(
  ctx: CanvasRenderingContext2D,
  rows: { label: string; value: string; strong?: boolean }[],
  top: number,
): number {
  let y = top;
  for (const row of rows) {
    if (row.strong) {
      ctx.strokeStyle = LINE;
      ctx.beginPath();
      ctx.moveTo(420, y - 16);
      ctx.lineTo(TOTAL_VALUE_X, y - 16);
      ctx.stroke();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = row.strong ? INK : MUTED;
    setFont(ctx, row.strong ? 13 : 12, row.strong ? 600 : 400);
    ctx.fillText(row.label, 420, y);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    setFont(ctx, row.strong ? 16 : 12, row.strong ? 700 : 600);
    ctx.fillText(row.value, TOTAL_VALUE_X, y);
    y += row.strong ? 29 : 23;
  }
  return y;
}

/* Single sale receipt ------------------------------------------------------ */

const RECEIPT_H = 800;

export async function renderReceiptImage(data: ReceiptImageData): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = RECEIPT_H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not open a drawing canvas.");
  ctx.scale(SCALE, SCALE);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  drawPaper(ctx, RECEIPT_H);
  await drawHeader(ctx, {
    farmName: data.farmName,
    farmDetails: data.farmDetails,
    logo: data.logo,
    documentLabel: "SALES RECEIPT",
    reference: data.receiptNumber,
    metaLabel: data.dateLabel,
  });

  // Customer
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 10, 700);
  ctx.fillText("BILLED TO", PAD, 208);
  ctx.fillStyle = INK;
  setFont(ctx, 16, 600);
  ctx.fillText(truncate(ctx, data.customer, W - PAD * 2), PAD, 234);

  // Item table
  const tableTop = 264;
  ctx.fillStyle = GREEN_TINT;
  roundedRect(ctx, PAD, tableTop, W - PAD * 2, 40, 8);
  ctx.fill();

  const columns = { qty: 470, price: 566, total: TOTAL_VALUE_X - 16 };
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 9.5, 700);
  ctx.fillText("ITEM", PAD + 16, tableTop + 25);
  ctx.textAlign = "right";
  ctx.fillText("QTY", columns.qty, tableTop + 25);
  ctx.fillText("COST / BOX", columns.price, tableTop + 25);
  ctx.fillText("TOTAL", columns.total, tableTop + 25);

  const rowTop = tableTop + 40;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, rowTop);
  ctx.lineTo(W - PAD, rowTop);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  setFont(ctx, 16, 600);
  ctx.fillText(truncate(ctx, data.cropName, 280), PAD + 16, rowTop + 32);
  ctx.fillStyle = MUTED;
  setFont(ctx, 12, 400);
  ctx.fillText("Boxes sold", PAD + 16, rowTop + 53);

  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  setFont(ctx, 14, 600);
  ctx.fillText(String(data.quantity), columns.qty, rowTop + 36);
  ctx.fillText(formatCurrency(data.unitPrice), columns.price, rowTop + 36);
  ctx.fillText(formatCurrency(data.subtotal), columns.total, rowTop + 36);

  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(PAD, rowTop + 68);
  ctx.lineTo(W - PAD, rowTop + 68);
  ctx.stroke();

  // Payment status badge
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 10, 700);
  ctx.fillText("PAYMENT STATUS", PAD, 424);

  const colors = STATUS_COLORS[data.status];
  setFont(ctx, 11, 700);
  const badgeWidth = ctx.measureText(data.statusLabel).width + 28;
  const badgeTop = 436;
  ctx.fillStyle = colors.background;
  roundedRect(ctx, PAD, badgeTop, badgeWidth, 32, 16);
  ctx.fill();
  ctx.fillStyle = colors.text;
  ctx.fillText(data.statusLabel, PAD + 14, badgeTop + 21);

  // Totals
  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: "Box subtotal", value: formatCurrency(data.subtotal) },
  ];
  if (data.discount > 0) {
    rows.push({ label: "Discount", value: `− ${formatCurrency(data.discount)}` });
  }
  if (data.vat > 0) {
    rows.push({
      label: `VAT (${data.vatRate}%)`,
      value: formatCurrency(data.vat),
    });
  }
  rows.push({ label: "Total amount", value: formatCurrency(data.total), strong: true });
  rows.push({ label: "Cash paid", value: formatCurrency(data.cash) });
  rows.push({ label: "Credit balance due", value: formatCurrency(data.credit) });

  drawTotals(ctx, rows, 432);

  // Footer
  ctx.strokeStyle = "#d3cbb4";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(PAD, 620);
  ctx.lineTo(W - PAD, 620);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = "left";
  ctx.fillStyle = GREEN;
  setFont(ctx, 18, 600, true);
  ctx.fillText("Thank you for your business.", PAD, 660);

  ctx.fillStyle = MUTED;
  setFont(ctx, 12, 400);
  wrapText(
    ctx,
    data.farmDetails || "Contact the farm for questions about this receipt.",
    PAD,
    688,
    W - PAD * 2,
    17,
    2,
  );

  ctx.fillStyle = MUTED;
  setFont(ctx, 10.5, 400);
  ctx.fillText(
    `Receipt ${data.receiptNumber} · Issued ${data.dateLabel} · ${data.customer}`,
    PAD,
    754,
  );
  ctx.textAlign = "right";
  ctx.fillText("Generated with Farm Ledger", W - PAD, 754);

  return canvas;
}

/* Customer statement / proforma invoice ----------------------------------- */

export type StatementMode = "receipt" | "proforma";

export type StatementLine = {
  dateLabel: string;
  cropName: string;
  receiptNumber: string;
  quantity: number;
  total: number;
};

export type StatementImageData = {
  farmName: string;
  farmDetails: string;
  logo: string | null;
  mode: StatementMode;
  reference: string;
  issuedLabel: string;
  validUntilLabel: string;
  customer: string;
  /** Column heading for the quantity, e.g. "Crates" on a poultry receipt. */
  unitLabel?: string;
  lines: StatementLine[];
  subtotal: number;
  discount: number;
  vat: number;
  total: number;
  cash: number;
  credit: number;
  status: PaymentStatus;
  statusLabel: string;
};

const MAX_STATEMENT_ROWS = 10;

/** Render a customer receipt or proforma invoice covering every purchase. */
export async function renderStatementImage(
  data: StatementImageData,
): Promise<HTMLCanvasElement> {
  const shown = data.lines.slice(0, MAX_STATEMENT_ROWS);
  const hidden = Math.max(0, data.lines.length - shown.length);
  const proforma = data.mode === "proforma";

  const tableTop = 264;
  const rowHeight = 42;
  const rowsTop = tableTop + 40;
  const rowsHeight = shown.length * rowHeight + (hidden > 0 ? 24 : 0);
  const blockTop = rowsTop + rowsHeight + 34;

  const totalRows: { label: string; value: string; strong?: boolean }[] = [
    { label: data.unitLabel ? "Subtotal" : "Box subtotal", value: formatCurrency(data.subtotal) },
  ];
  if (data.discount > 0) {
    totalRows.push({ label: "Discount", value: `− ${formatCurrency(data.discount)}` });
  }
  if (data.vat > 0) {
    totalRows.push({ label: "VAT", value: formatCurrency(data.vat) });
  }
  if (proforma) {
    totalRows.push({ label: "Total due", value: formatCurrency(data.total), strong: true });
  } else {
    totalRows.push({ label: "Total purchases", value: formatCurrency(data.total), strong: true });
    totalRows.push({ label: "Cash paid", value: formatCurrency(data.cash) });
    totalRows.push({ label: "Balance due", value: formatCurrency(data.credit) });
  }

  const footerRule = blockTop + Math.max(totalRows.length * 23 + 26, 78) + 44;
  const H = footerRule + 150;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = Math.round(H) * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not open a drawing canvas.");
  ctx.scale(SCALE, SCALE);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  drawPaper(ctx, H);
  await drawHeader(ctx, {
    farmName: data.farmName,
    farmDetails: data.farmDetails,
    logo: data.logo,
    documentLabel: proforma ? "PROFORMA INVOICE" : "CUSTOMER RECEIPT",
    reference: data.reference,
    metaLabel: `Issued ${data.issuedLabel}`,
  });

  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 10, 700);
  ctx.fillText("BILLED TO", PAD, 208);
  ctx.fillStyle = INK;
  setFont(ctx, 16, 600);
  ctx.fillText(truncate(ctx, data.customer, W - PAD * 2), PAD, 234);

  const columns = { qty: 560, total: W - PAD - 16 };
  drawTableHead(ctx, tableTop, "PURCHASE", [
    { label: (data.unitLabel ?? "Boxes").toUpperCase(), x: columns.qty },
    { label: "AMOUNT", x: columns.total },
  ]);

  shown.forEach((line, index) => {
    const top = rowsTop + index * rowHeight;
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    setFont(ctx, 14.5, 600);
    ctx.fillText(truncate(ctx, line.cropName, 340), PAD + 16, top + 22);
    ctx.fillStyle = MUTED;
    setFont(ctx, 11, 400);
    ctx.fillText(
      truncate(ctx, `${line.dateLabel} · ${line.receiptNumber}`, 340),
      PAD + 16,
      top + 39,
    );
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    setFont(ctx, 13, 600);
    ctx.fillText(String(line.quantity), columns.qty, top + 28);
    ctx.fillText(formatCurrency(line.total), columns.total, top + 28);

    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, top + rowHeight - 1);
    ctx.lineTo(W - PAD, top + rowHeight - 1);
    ctx.stroke();
  });

  if (hidden > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = MUTED;
    setFont(ctx, 11, 400);
    ctx.fillText(
      `+ ${hidden} more ${hidden === 1 ? "purchase" : "purchases"} included in the total`,
      PAD + 16,
      rowsTop + shown.length * rowHeight + 16,
    );
  }

  // Left column: payment status on a receipt, validity on a proforma.
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  setFont(ctx, 10, 700);
  if (proforma) {
    ctx.fillText("VALID UNTIL", PAD, blockTop);
    ctx.fillStyle = INK;
    setFont(ctx, 14, 600);
    ctx.fillText(data.validUntilLabel, PAD, blockTop + 22);
    ctx.fillStyle = MUTED;
    setFont(ctx, 10.5, 400);
    wrapText(
      ctx,
      "Proforma only — not a receipt. Goods are reserved until this date.",
      PAD,
      blockTop + 44,
      300,
      15,
      2,
    );
  } else {
    ctx.fillText("PAYMENT STATUS", PAD, blockTop);
    const colors = STATUS_COLORS[data.status];
    setFont(ctx, 11, 700);
    const badgeWidth = ctx.measureText(data.statusLabel).width + 28;
    ctx.fillStyle = colors.background;
    roundedRect(ctx, PAD, blockTop + 12, badgeWidth, 32, 16);
    ctx.fill();
    ctx.fillStyle = colors.text;
    ctx.fillText(data.statusLabel, PAD + 14, blockTop + 33);
  }

  drawTotals(ctx, totalRows, blockTop + 4);

  // Footer
  ctx.strokeStyle = "#d3cbb4";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(PAD, footerRule);
  ctx.lineTo(W - PAD, footerRule);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = "left";
  ctx.fillStyle = GREEN;
  setFont(ctx, 18, 600, true);
  ctx.fillText(
    proforma ? "We look forward to supplying you." : "Thank you for your business.",
    PAD,
    footerRule + 38,
  );

  ctx.fillStyle = MUTED;
  setFont(ctx, 12, 400);
  wrapText(
    ctx,
    data.farmDetails ||
      (proforma
        ? "Contact the farm to confirm this proforma invoice."
        : "Contact the farm for questions about this receipt."),
    PAD,
    footerRule + 64,
    W - PAD * 2,
    17,
    2,
  );

  ctx.fillStyle = MUTED;
  setFont(ctx, 10.5, 400);
  ctx.fillText(
    `${proforma ? "Proforma" : "Receipt"} ${data.reference} · Issued ${data.issuedLabel} · ${data.customer}`,
    PAD,
    footerRule + 112,
  );
  ctx.textAlign = "right";
  ctx.fillText("Generated with Farm Ledger", W - PAD, footerRule + 112);

  return canvas;
}
