import type { FeaturePermissions, PromotionEntry } from "./permissions";

export const DEFAULT_PLANTS_PER_BOX = 4;

/** A kind of plastic box the farm collects and plants into. */
export type PlasticType = {
  id: string;
  name: string;
};

export const DEFAULT_PLASTICS: PlasticType[] = [{ id: "standard-box", name: "Standard box" }];

/* Business branches -------------------------------------------------------- */

/** A business branch that sends production, sales and expense entries to admin. */
export type Branch = {
  id: string;
  name: string;
};

export const DEFAULT_BRANCHES: Branch[] = [{ id: "main-branch", name: "Main branch" }];

export function branchName(branches: Branch[], branchId: string): string {
  return branches.find((branch) => branch.id === branchId)?.name ?? "Unassigned branch";
}

/** One logged collection of plastic boxes — farm-wide, not tied to a crop. */
export type CollectionEntry = {
  id: string;
  plasticId: string;
  quantity: number;
  /** Cedis paid per box, so the entry total is quantity × cost per box. */
  costPerBox: number;
  loggedAt: string;
};

/* Discarded boxes ---------------------------------------------------------- */

export const DISCARD_REASONS = [
  { id: "weak", label: "Too weak to plant" },
  { id: "punctured", label: "Punctured" },
  { id: "other", label: "Other reason" },
] as const;

/** A box taken out of farm stock because it cannot be planted. */
export type DiscardEntry = {
  id: string;
  plasticId: string;
  quantity: number;
  reasonId: string;
  note: string;
  loggedAt: string;
};

export type DiscardInput = Omit<DiscardEntry, "id" | "loggedAt">;

export function newDiscardEntry(input: DiscardInput): DiscardEntry {
  return { ...input, id: newId("discard"), loggedAt: new Date().toISOString() };
}

export function discardReasonLabel(reasonId: string, note: string): string {
  if (reasonId === "other") return note.trim() || "Other reason";
  return DISCARD_REASONS.find((reason) => reason.id === reasonId)?.label ?? "Other reason";
}

export function totalDiscarded(discards: DiscardEntry[]): number {
  return discards.reduce((total, entry) => total + entry.quantity, 0);
}

export function discardedByPlastic(discards: DiscardEntry[], plasticId: string): number {
  return discards
    .filter((entry) => entry.plasticId === plasticId)
    .reduce((total, entry) => total + entry.quantity, 0);
}

/* Lost plants ------------------------------------------------------------- */

export const LOSS_REASONS = [
  { id: "pest", label: "Pest damage" },
  { id: "stunted", label: "Stunted growth" },
  { id: "elongated", label: "Elongated growth" },
  { id: "other", label: "Other reason" },
] as const;

/** Plants that did not survive a crop's batches. */
export type LossEntry = {
  id: string;
  quantity: number;
  reasonId: string;
  note: string;
  loggedAt: string;
};

export type LossInput = Omit<LossEntry, "id" | "loggedAt">;

export function newLossEntry(input: LossInput): LossEntry {
  return { ...input, id: newId("loss"), loggedAt: new Date().toISOString() };
}

export function lossReasonLabel(reasonId: string, note: string): string {
  if (reasonId === "other") return note.trim() || "Other reason";
  return LOSS_REASONS.find((reason) => reason.id === reasonId)?.label ?? "Other reason";
}

/** One saved planting batch for a crop. */
export type PlantingEntry = {
  id: string;
  plasticId: string;
  boxesPlanted: number;
  plantsPerBox: number;
  datePlanted: string;
  loggedAt: string;
};

export type CropRecord = {
  boxProtectorsInstalled: number;
  plantingEntries: PlantingEntry[];
  lossEntries: LossEntry[];
};

export type Records = Record<string, CropRecord>;

export function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Money is always kept to two decimal places. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function createRecord(): CropRecord {
  return {
    boxProtectorsInstalled: 0,
    plantingEntries: [],
    lossEntries: [],
  };
}

export function newCollectionEntry(
  plasticId: string,
  quantity: number,
  costPerBox = 0,
): CollectionEntry {
  return {
    id: newId("collection"),
    plasticId,
    quantity,
    costPerBox: Math.max(0, round2(costPerBox)),
    loggedAt: new Date().toISOString(),
  };
}

/** Total cedis spent on a collection entry (boxes × cost per box). */
export function collectionCost(entry: Pick<CollectionEntry, "quantity" | "costPerBox">): number {
  return round2(entry.quantity * (entry.costPerBox ?? 0));
}

export function totalBoxCost(collections: CollectionEntry[]): number {
  return round2(collections.reduce((total, entry) => total + collectionCost(entry), 0));
}

export function newPlantingEntry(
  input: Omit<PlantingEntry, "id" | "loggedAt">,
): PlantingEntry {
  return {
    ...input,
    id: newId("planting"),
    loggedAt: new Date().toISOString(),
  };
}

export function boxesPlanted(record: CropRecord): number {
  return record.plantingEntries.reduce((total, entry) => total + entry.boxesPlanted, 0);
}

export function totalPlants(record: CropRecord): number {
  return record.plantingEntries.reduce(
    (total, entry) => total + entry.boxesPlanted * entry.plantsPerBox,
    0,
  );
}

export function totalLosses(record: CropRecord): number {
  return record.lossEntries.reduce((total, entry) => total + entry.quantity, 0);
}

/** Plants still standing once logged losses are taken off the planted total. */
export function plantsRemaining(record: CropRecord): number {
  return Math.max(0, totalPlants(record) - totalLosses(record));
}

export function lossesByReason(record: CropRecord, reasonId: string): number {
  return record.lossEntries
    .filter((entry) => entry.reasonId === reasonId)
    .reduce((total, entry) => total + entry.quantity, 0);
}

export function averagePlantsPerBox(record: CropRecord): number | null {
  const boxes = boxesPlanted(record);
  if (boxes <= 0) return null;
  return totalPlants(record) / boxes;
}

export function lastPlantedDate(record: CropRecord): string {
  let latest = "";
  for (const entry of record.plantingEntries) {
    if (entry.datePlanted > latest) latest = entry.datePlanted;
  }
  return latest;
}

export function totalCollected(collections: CollectionEntry[]): number {
  return collections.reduce((total, entry) => total + entry.quantity, 0);
}

export function collectedByPlastic(collections: CollectionEntry[], plasticId: string): number {
  return collections
    .filter((entry) => entry.plasticId === plasticId)
    .reduce((total, entry) => total + entry.quantity, 0);
}

export function plasticName(plastics: PlasticType[], plasticId: string): string {
  return plastics.find((plastic) => plastic.id === plasticId)?.name ?? "Unknown plastic";
}

export function formatPlantedDate(value: string): string {
  if (!value) return "Not set";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatLoggedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatCount(value: number): string {
  return value.toLocaleString();
}

export function formatAverage(value: number): string {
  return Number.isInteger(value) ? formatCount(value) : value.toFixed(1);
}

/* Harvest timing ---------------------------------------------------------- */

export const HARVEST_READY_DAYS = 56;
export const HARVEST_END_DAYS = 84;
/** Week 6 is the protection window for a pesticide application. */
export const PESTICIDE_WEEK = 6;

export type HarvestStage = "growing" | "harvest" | "end";

export type HarvestStatus = {
  days: number;
  weeks: number;
  stage: HarvestStage;
  label: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days/weeks since planting, with the growth stage used by badges and alerts. */
export function harvestStatus(datePlanted: string, now = new Date()): HarvestStatus | null {
  if (!datePlanted) return null;
  const [year, month, day] = datePlanted.split("-").map(Number);
  if (!year || !month || !day) return null;
  const planted = new Date(year, month - 1, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.max(0, Math.floor((today.getTime() - planted.getTime()) / DAY_MS));
  const weeks = Math.floor(days / 7);
  const stage: HarvestStage =
    days >= HARVEST_END_DAYS ? "end" : days >= HARVEST_READY_DAYS ? "harvest" : "growing";
  const label =
    stage === "growing"
      ? `Growing (Week ${Math.min(weeks, 7)})`
      : stage === "harvest"
        ? `Harvest ready (Week ${weeks})`
        : `End harvest (Week ${weeks})`;
  return { days, weeks, stage, label };
}

/* Sales, customers & receipts --------------------------------------------- */

export type Sale = {
  id: string;
  cropId: string;
  /** Boxes sold. */
  quantity: number;
  /** Cedis charged per box. */
  unitPrice: number;
  /** Cedis taken off the box subtotal. */
  discount: number;
  /** VAT percentage entered when the invoice is made — 0 means no VAT line. */
  vatRate: number;
  cashAmount: number;
  creditAmount: number;
  /** Business branch that logged this sale. */
  branchId: string;
  dateSold: string;
  customerName: string;
  customerContact: string;
  receiptNumber: number;
  loggedAt: string;
};

type SaleMoney = Pick<Sale, "quantity" | "unitPrice" | "discount" | "vatRate">;

/** Boxes × cost per box, before discount and VAT. */
export function saleSubtotal(sale: Pick<Sale, "quantity" | "unitPrice">): number {
  return round2(Math.max(0, sale.quantity) * Math.max(0, sale.unitPrice ?? 0));
}

export function saleDiscount(sale: Pick<Sale, "discount">): number {
  return round2(Math.max(0, sale.discount ?? 0));
}

/** Amount VAT is charged on: box subtotal minus discount. */
export function saleTaxable(sale: SaleMoney): number {
  return round2(Math.max(0, saleSubtotal(sale) - saleDiscount(sale)));
}

export function saleVat(sale: SaleMoney): number {
  return round2(saleTaxable(sale) * (Math.max(0, sale.vatRate ?? 0) / 100));
}

/** What the customer owes for this sale, including any VAT entered. */
export function saleTotal(sale: SaleMoney): number {
  return round2(saleTaxable(sale) + saleVat(sale));
}

/** Unpaid portion of a sale. */
export function saleBalance(sale: Pick<Sale, "cashAmount"> & SaleMoney): number {
  return round2(Math.max(0, saleTotal(sale) - Math.max(0, sale.cashAmount)));
}

/** Everything a sale form supplies; the balance and receipt number are derived. */
export type SaleInput = Omit<Sale, "id" | "loggedAt" | "receiptNumber" | "creditAmount">;

export type FarmProfile = {
  name: string;
  details: string;
  phone: string;
  email: string;
  location: string;
  logo: string | null;
};

/** A blank profile: every farm fills in its own name, contact details and logo. */
export const DEFAULT_FARM: FarmProfile = {
  name: "",
  details: "",
  phone: "",
  email: "",
  location: "",
  logo: null,
};

/** Contact line for receipts: phone, email and location, in that order. */
export function farmContactLine(farm: FarmProfile): string {
  return [farm.phone, farm.email, farm.location].filter((part) => part.trim()).join(" · ");
}

export const FIRST_RECEIPT_NUMBER = 1001;

export function newSale(input: SaleInput, receiptNumber: number): Sale {
  return {
    ...input,
    unitPrice: Math.max(0, round2(input.unitPrice)),
    discount: Math.max(0, round2(input.discount)),
    vatRate: Math.max(0, input.vatRate),
    cashAmount: Math.max(0, round2(input.cashAmount)),
    creditAmount: saleBalance(input),
    id: newId("sale"),
    receiptNumber,
    loggedAt: new Date().toISOString(),
  };
}

/** Apply edited sale figures and keep the credit balance in step with the total. */
export function withSaleInput(sale: Sale, input: SaleInput): Sale {
  return {
    ...sale,
    ...input,
    unitPrice: Math.max(0, round2(input.unitPrice)),
    discount: Math.max(0, round2(input.discount)),
    vatRate: Math.max(0, input.vatRate),
    cashAmount: Math.max(0, round2(input.cashAmount)),
    creditAmount: saleBalance(input),
  };
}

export type PaymentStatus = "paid" | "partial" | "credit";

export function paymentStatus(sale: Pick<Sale, "cashAmount" | "creditAmount">): PaymentStatus {
  if (sale.creditAmount <= 0) return "paid";
  if (sale.cashAmount > 0) return "partial";
  return "credit";
}

export function paymentStatusLabel(status: PaymentStatus): string {
  if (status === "paid") return "PAID IN FULL";
  if (status === "partial") return "PARTIAL / CREDIT";
  return "CREDIT";
}

export function receiptLabel(receiptNumber: number): string {
  return `#REC-${receiptNumber}`;
}

export const CURRENCY_CODE = "GHS";
export const CURRENCY_SYMBOL = "GH₵";

/** Money is shown in Ghana cedis. */
export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${CURRENCY_SYMBOL} ${safe.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCustomer(name: string, contact: string): string {
  const customer = name.trim() || "Walk-in customer";
  const details = contact.trim() || "No contact";
  return `${customer} : ${details}`;
}

export type SalesSummary = {
  totalSales: number;
  totalCash: number;
  totalCredit: number;
  count: number;
};

export type CustomerSummary = {
  key: string;
  name: string;
  contact: string;
  sales: Sale[];
  totals: SalesSummary;
  lastPurchase: string;
};

export function customerKey(sale: Pick<Sale, "customerName" | "customerContact">): string {
  return `${sale.customerName.trim().toLowerCase()}||${sale.customerContact.trim().toLowerCase()}`;
}

/** Group a ledger into one account per customer name and contact. */
export function groupByCustomer(sales: Sale[]): CustomerSummary[] {
  const groups = new Map<string, CustomerSummary>();
  for (const sale of sales) {
    const key = customerKey(sale);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        name: sale.customerName.trim() || "Walk-in customer",
        contact: sale.customerContact.trim(),
        sales: [],
        totals: { totalSales: 0, totalCash: 0, totalCredit: 0, count: 0 },
        lastPurchase: sale.dateSold,
      };
      groups.set(key, group);
    }
    group.sales.push(sale);
    group.totals.totalSales += saleTotal(sale);
    group.totals.totalCash += sale.cashAmount;
    group.totals.totalCredit += sale.creditAmount;
    group.totals.count += 1;
    if (sale.dateSold > group.lastPurchase) group.lastPurchase = sale.dateSold;
  }
  return [...groups.values()].sort(
    (a, b) => b.totals.totalSales - a.totals.totalSales || a.name.localeCompare(b.name),
  );
}

/** Aggregated payment status for a customer's combined purchases. */
export function statementStatus(totals: Pick<SalesSummary, "totalCash" | "totalCredit">): PaymentStatus {
  if (totals.totalCredit <= 0) return "paid";
  if (totals.totalCash > 0) return "partial";
  return "credit";
}

export function salesSummary(sales: Sale[]): SalesSummary {
  return sales.reduce<SalesSummary>(
    (summary, sale) => ({
      totalSales: round2(summary.totalSales + saleTotal(sale)),
      totalCash: round2(summary.totalCash + sale.cashAmount),
      totalCredit: round2(summary.totalCredit + sale.creditAmount),
      count: summary.count + 1,
    }),
    { totalSales: 0, totalCash: 0, totalCredit: 0, count: 0 },
  );
}

/** Proforma invoices get their own reference, separate from sales receipts. */
export function proformaLabel(reference: number): string {
  return `#PRO-${reference}`;
}

/* Virtual spending wallets ------------------------------------------------ */

/** Every cedi of completed sales is split across these three wallets. */
export type WalletId = "salaries" | "reserve" | "planting";

export type WalletConfig = {
  /** Percentage of completed sales sent to each wallet. */
  salaries: number;
  reserve: number;
  planting: number;
  /** Percentage of the planting wallet ring-fenced for nutrient solution. */
  nutrientReserve: number;
};

export const DEFAULT_WALLET_CONFIG: WalletConfig = {
  salaries: 33.33,
  reserve: 33.33,
  planting: 33.33,
  nutrientReserve: 20,
};

export const WALLETS: { id: WalletId; name: string; short: string; purpose: string }[] = [
  {
    id: "salaries",
    name: "Salaries wallet",
    short: "Salaries",
    purpose: "Staff pay, job-title shares and monthly payroll.",
  },
  {
    id: "reserve",
    name: "Reserve & company building",
    short: "Reserve",
    purpose:
      "Box protectors, planting containers, tricycles, land, assets and settling external investment.",
  },
  {
    id: "planting",
    name: "Planting & packaging",
    short: "Planting",
    purpose:
      "Nutrient solution (20% reserved), planting cups, packaging plastics, wraps, stickers, foam, water and transport.",
  },
];

export function walletName(walletId: WalletId): string {
  return WALLETS.find((wallet) => wallet.id === walletId)?.name ?? "Unassigned wallet";
}

export function walletShare(config: WalletConfig, walletId: WalletId): number {
  return Math.max(0, config[walletId]);
}

/** Categories that clearly belong to one wallet, used as the default on the form. */
export function defaultWalletForCategory(category: string): WalletId {
  const value = category.trim().toLowerCase();
  if (["employee commission", "salaries", "salary", "wages"].includes(value)) return "salaries";
  if (
    [
      "box protectors",
      "planting containers",
      "drilling machine",
      "assets",
      "external investment",
      "investment repayment",
    ].includes(value)
  ) {
    return "reserve";
  }
  return "planting";
}

/** A sale only funds the wallets once the customer has paid it in full. */
export function isCompletedSale(sale: Pick<Sale, "cashAmount" | "creditAmount"> & SaleMoney): boolean {
  return saleBalance(sale) <= 0;
}

export function completedSalesTotal(sales: Sale[]): number {
  return round2(sales.filter((sale) => isCompletedSale(sale)).reduce((sum, sale) => sum + saleTotal(sale), 0));
}

/** How much of completed sales lands in each virtual wallet. */
export function walletFunding(
  sales: Sale[],
  config: WalletConfig,
): Record<WalletId, number> {
  const completed = completedSalesTotal(sales);
  return {
    salaries: round2(completed * (Math.max(0, config.salaries) / 100)),
    reserve: round2(completed * (Math.max(0, config.reserve) / 100)),
    planting: round2(completed * (Math.max(0, config.planting) / 100)),
  };
}

/* Salaries, staff & payslips ---------------------------------------------- */

/** A member of staff paid from the salaries wallet. */
export type Staff = {
  /** YY + MM + 3-digit serial (e.g. 2611001). Generated, never typed. */
  id: string;
  name: string;
  jobTitle: string;
  /** Agreed monthly pay in cedis, taken from the plan's band for the job title. */
  monthlySalary: number;
  /** A figure stays pending until admin approves it; only approved pay is released. */
  salaryStatus: "pending" | "approved";
  /** Admin-assigned ⭐ Special Business Partner, at most two at a time. */
  specialPartner?: boolean;
  /** Live feature switches, derived from the title until the owner customises them. */
  permissions?: FeaturePermissions;
  /** Immutable promotion, pay and partner history for this employee. */
  promotionHistory?: PromotionEntry[];
  branchId: string;
  joinedAt: string;
};

/** Admin can mark at most two people as Special Business Partners. */
export const MAX_SPECIAL_PARTNERS = 2;

/** Staff ID: last two digits of the year, month number, then 001, 002, … */
export function nextStaffId(staff: Staff[], now = new Date()): string {
  const prefix = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  let highest = 0;
  for (const member of staff) {
    if (!member.id.startsWith(prefix)) continue;
    const serial = Number(member.id.slice(prefix.length));
    if (Number.isFinite(serial)) highest = Math.max(highest, serial);
  }
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}

/** Payslip for one staff member, either a monthly salary or an annual bonus. */
export type Payslip = {
  id: string;
  staffId: string;
  staffName: string;
  jobTitle: string;
  /** Month being paid, as YYYY-MM. */
  month: string;
  kind: "salary" | "bonus";
  label: string;
  /** Percentage of the wallet that was paid. */
  percent: number;
  /** Agreed monthly figure behind this payslip (0 for a bonus). */
  monthlySalary: number;
  /** Wallet balance at the moment admin released the payment. */
  walletAvailable: number;
  amount: number;
  branchId: string;
  paidAt: string;
};

/** An annual bonus defined by admin, paid as a percentage of the reserve wallet. */
export type AnnualBonus = {
  id: string;
  staffId: string;
  label: string;
  percent: number;
  year: number;
  /** Set once paid; the money comes out of the reserve wallet. */
  paidPayslipId: string | null;
};

export function newAnnualBonus(input: Omit<AnnualBonus, "id" | "paidPayslipId">): AnnualBonus {
  return { ...input, id: newId("bonus"), paidPayslipId: null };
}

export function staffName(staff: Staff[], staffId: string): string {
  return staff.find((member) => member.id === staffId)?.name ?? "Unknown staff";
}

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonth(value: string): string {
  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return value;
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

/** What a staff member earns from the money currently sitting in a wallet. */
export function payrollAmount(percent: number, walletBalance: number): number {
  return round2(Math.max(0, walletBalance) * (Math.max(0, percent) / 100));
}

/** Only an approved monthly figure may enter a payroll run. */
export function salaryApproved(
  member: Pick<Staff, "monthlySalary" | "salaryStatus">,
): boolean {
  return member.salaryStatus === "approved" && member.monthlySalary > 0;
}

/**
 * What one person is actually paid this month. The agreed monthly figure is paid
 * in full while the salaries wallet covers every approved figure; when the
 * wallet holds less, the money is shared out in proportion to the agreed pay.
 */
export function salaryPayable(
  monthlySalary: number,
  committed: number,
  available: number,
): number {
  const wage = Math.max(0, monthlySalary);
  const total = Math.max(0, committed);
  if (wage <= 0 || total <= 0) return 0;
  const pot = Math.max(0, available);
  if (pot >= total) return round2(wage);
  return round2(wage * (pot / total));
}

export function alreadyPaid(
  payslips: Payslip[],
  staffId: string,
  month: string,
): Payslip | null {
  return (
    payslips.find(
      (payslip) =>
        payslip.kind === "salary" && payslip.staffId === staffId && payslip.month === month,
    ) ?? null
  );
}

/* Hatchery ---------------------------------------------------------------- */

/** One set of eggs in the hatchery and the chicks that came out of it. */
export type HatcheryBatch = {
  id: string;
  name: string;
  /** Date the eggs were set, as YYYY-MM-DD. */
  dateSet: string;
  eggsSet: number;
  chicksHatched: number;
  notes: string;
  loggedAt: string;
};

export type HatcheryBatchInput = Omit<HatcheryBatch, "id" | "loggedAt">;

export function newHatcheryBatch(input: HatcheryBatchInput): HatcheryBatch {
  return {
    ...input,
    name: input.name.trim() || "Hatch batch",
    eggsSet: Math.max(0, Math.floor(input.eggsSet)),
    chicksHatched: Math.max(0, Math.floor(input.chicksHatched)),
    notes: input.notes.trim(),
    id: newId("hatchery-batch"),
    loggedAt: new Date().toISOString(),
  };
}

export function hatcheryHatchRate(batch: Pick<HatcheryBatch, "eggsSet" | "chicksHatched">): number | null {
  if (batch.eggsSet <= 0) return null;
  return round2((batch.chicksHatched / batch.eggsSet) * 100);
}

export type HatcherySummary = {
  batches: number;
  eggsSet: number;
  chicksHatched: number;
  hatchRate: number | null;
};

export function hatcherySummary(batches: HatcheryBatch[]): HatcherySummary {
  const eggsSet = batches.reduce((total, batch) => total + batch.eggsSet, 0);
  const chicksHatched = batches.reduce((total, batch) => total + batch.chicksHatched, 0);
  return {
    batches: batches.length,
    eggsSet,
    chicksHatched,
    hatchRate: eggsSet > 0 ? round2((chicksHatched / eggsSet) * 100) : null,
  };
}

/* Owner & external investment --------------------------------------------- */

/** Money the owner (or an outside investor) puts in, repaid from a wallet. */
export type Investment = {
  id: string;
  investor: string;
  purpose: string;
  amount: number;
  dateInvested: string;
  /** Wallet that repays this investment. */
  repayWallet: WalletId;
  repayments: { id: string; amount: number; date: string; note: string }[];
  loggedAt: string;
};

export type InvestmentInput = Omit<Investment, "id" | "loggedAt" | "repayments">;

export function newInvestment(input: InvestmentInput): Investment {
  return {
    ...input,
    amount: Math.max(0, round2(input.amount)),
    id: newId("investment"),
    repayments: [],
    loggedAt: new Date().toISOString(),
  };
}

export function investmentRepaid(investment: Investment): number {
  return round2(investment.repayments.reduce((sum, repayment) => sum + repayment.amount, 0));
}

export function investmentOutstanding(investment: Investment): number {
  return round2(Math.max(0, investment.amount) - investmentRepaid(investment));
}

export type WalletLedgerEntry = {
  id: WalletId;
  name: string;
  percent: number;
  funded: number;
  expenses: number;
  payroll: number;
  bonuses: number;
  repayments: number;
  spent: number;
  balance: number;
  nutrientReserved: number;
  nutrientSpent: number;
  nutrientRemaining: number;
};

/**
 * Running balance for each virtual wallet. Wallets are allowed to go negative,
 * which is how an exhausted wallet records costs beyond its funding.
 */
export function buildWalletLedger(
  sales: Sale[],
  expenses: Expense[],
  payslips: Payslip[],
  investments: Investment[],
  config: WalletConfig,
): WalletLedgerEntry[] {
  const funded = walletFunding(sales, config);
  return WALLETS.map((wallet) => {
    // Asset upkeep is paid from the asset's own 10% reserve, not a farm wallet.
    const walletExpenses = expenses.filter(
      (expense) => expense.walletId === wallet.id && !expense.assetId && expenseApproved(expense),
    );
    const expenseTotal = round2(walletExpenses.reduce((sum, expense) => sum + expense.amount, 0));
    const payroll = round2(
      payslips
        .filter((payslip) => payslip.kind === "salary")
        .reduce((sum, payslip) => sum + payslip.amount, 0),
    );
    const bonuses = round2(
      payslips
        .filter((payslip) => payslip.kind === "bonus")
        .reduce((sum, payslip) => sum + payslip.amount, 0),
    );
    const repayments = round2(
      investments
        .filter((investment) => investment.repayWallet === wallet.id)
        .reduce((sum, investment) => sum + investmentRepaid(investment), 0),
    );
    const spent = round2(
      expenseTotal +
        (wallet.id === "salaries" ? payroll : 0) +
        (wallet.id === "reserve" ? bonuses : 0) +
        repayments,
    );
    const nutrientReserved = round2(funded.planting * (config.nutrientReserve / 100));
    const nutrientSpent = round2(
      walletExpenses
        .filter((expense) => expense.nutrient)
        .reduce((sum, expense) => sum + expense.amount, 0),
    );
    return {
      id: wallet.id,
      name: wallet.name,
      percent: config[wallet.id],
      funded: funded[wallet.id],
      expenses: expenseTotal,
      payroll,
      bonuses,
      repayments,
      spent,
      balance: round2(funded[wallet.id] - spent),
      nutrientReserved: wallet.id === "planting" ? nutrientReserved : 0,
      nutrientSpent: wallet.id === "planting" ? nutrientSpent : 0,
      nutrientRemaining:
        wallet.id === "planting" ? round2(nutrientReserved - nutrientSpent) : 0,
    };
  });
}

/* Expenses ---------------------------------------------------------------- */

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Nutrient Solution",
  "Planting Cups",
  "Box Protectors",
  "Planting Containers",
  "Packaging Plastics",
  "Packaging Wraps",
  "Stickers",
  "Foam",
  "Water",
  "Transportation",
  "Assets",
  "Drilling Machine",
  "Employee Commission",
];

/** One operational cost paid by the farm. */
export type Expense = {
  id: string;
  category: string;
  item: string;
  amount: number;
  datePurchased: string;
  notes: string;
  /** Business branch that submitted this cost. */
  branchId: string;
  /** Virtual spending wallet this cost is paid from. */
  walletId: WalletId;
  /** Paid from the 20% nutrient-solution reserve inside the planting wallet. */
  nutrient: boolean;
  /** Revenue-generating asset this cost belongs to (e.g. the Aboboyaa). */
  assetId?: string;
  /** Maintenance spends the asset's 10% reserve; credit repays the purchase pool. */
  assetKind?: "maintenance" | "credit";
  /** Staff submissions above GH₵ 50 wait for owner review before hitting a wallet. */
  approval?: "approved" | "pending";
  submittedBy?: string;
  loggedAt: string;
};

/** A staff-submitted cost only counts once the owner approves a pending one. */
export function expenseApproved(expense: Pick<Expense, "approval">): boolean {
  return expense.approval !== "pending";
}

export type ExpenseInput = Omit<Expense, "id" | "loggedAt" | "walletId" | "nutrient"> & {
  walletId?: WalletId;
  nutrient?: boolean;
};

export function newExpense(input: ExpenseInput): Expense {
  return {
    ...input,
    amount: Math.max(0, round2(input.amount)),
    walletId: input.walletId ?? defaultWalletForCategory(input.category),
    nutrient: Boolean(input.nutrient),
    id: newId("expense"),
    loggedAt: new Date().toISOString(),
  };
}

/* Revenue-generating assets ---------------------------------------------- */

/** Expense category used by the asset wallet's ring-fenced spend records. */
export const ASSET_CATEGORY = "Revenue-Generating Asset";

/** One day's takings for a revenue-generating asset. */
export type AssetSalesEntry = {
  id: string;
  date: string;
  driverName: string;
  /** GH₵ expected for the day. */
  target: number;
  /** GH₵ actually collected. */
  actual: number;
  notes: string;
  loggedAt: string;
};

export type AssetRepayment = {
  id: string;
  amount: number;
  date: string;
  note: string;
};

export type AssetLoanTopUp = {
  id: string;
  amount: number;
  date: string;
  note: string;
};

export type AssetPayoutRole = "owner" | "partner1" | "partner2";

export type AssetPayout = {
  id: string;
  role: AssetPayoutRole;
  amount: number;
  date: string;
  note: string;
};

/**
 * A revenue-generating asset (the Aboboyaa cargo tricycle). While the purchase
 * credit is outstanding every cedi of takings is held in the credit pool; once
 * it is cleared, takings split 30% owner / 30% partner 1 / 30% partner 2 / 10%
 * maintenance reserve.
 */
export type RevenueAsset = {
  id: string;
  name: string;
  emoji: string;
  purchased: boolean;
  purchaseDate: string;
  /** GH₵ the owner expects the asset to collect each day. */
  defaultDailyTarget: number;
  /** Purchase credit taken on the asset; 0 when it was bought outright. */
  initialCredit: number;
  creditRepayments: AssetRepayment[];
  loanTopUps: AssetLoanTopUp[];
  payouts: AssetPayout[];
  salesEntries: AssetSalesEntry[];
};

export function defaultRevenueAsset(): RevenueAsset {
  return {
    id: "aboboyaa",
    name: "Aboboyaa cargo tricycle",
    emoji: "🛺",
    purchased: false,
    purchaseDate: todayIso(),
    defaultDailyTarget: 0,
    initialCredit: 0,
    creditRepayments: [],
    loanTopUps: [],
    payouts: [],
    salesEntries: [],
  };
}

/**
 * Today in Accra (GMT), so a daily entry always lands on the Ghanaian day
 * rather than whatever timezone the browser happens to be set to.
 */
export function accraTodayIso(now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Accra",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return todayIso();
  }
}

export function newAssetSalesEntry(
  input: Omit<AssetSalesEntry, "id" | "loggedAt">,
): AssetSalesEntry {
  return {
    ...input,
    target: Math.max(0, round2(input.target)),
    actual: Math.max(0, round2(input.actual)),
    id: newId("asset-sale"),
    loggedAt: new Date().toISOString(),
  };
}

export type AssetSplit = {
  owner: number;
  partner1: number;
  partner2: number;
  maintenance: number;
};

/** 30% owner · 30% partner 1 · 30% partner 2 · 10% maintenance reserve. */
export function splitAssetProceeds(amount: number): AssetSplit {
  const total = round2(Math.max(0, amount));
  const maintenance = round2(total * 0.1);
  const owner = round2(total * 0.3);
  const partner1 = round2(total * 0.3);
  const partner2 = round2(total - maintenance - owner - partner1);
  return { owner, partner1, partner2, maintenance };
}

export type AssetAllocation = {
  entryId: string;
  /** Split only once the purchase credit is fully repaid. */
  split: boolean;
  credit: number;
  owner: number;
  partner1: number;
  partner2: number;
  maintenance: number;
};

export type AssetLedger = {
  /** Credit still owed on the asset. */
  creditRemaining: number;
  creditRepaid: number;
  /** Takings held for repaying the purchase credit. */
  creditPool: number;
  /** Ring-fenced upkeep money: 10% of split takings + owner top-ups − upkeep spent. */
  maintenanceReserve: number;
  maintenanceEarned: number;
  maintenanceSpent: number;
  loaned: number;
  ownerEarned: number;
  partner1Earned: number;
  partner2Earned: number;
  ownerPaid: number;
  partner1Paid: number;
  partner2Paid: number;
  splitActive: boolean;
  totalTakings: number;
  allocations: AssetAllocation[];
};

/**
 * Replays the asset's takings and credit repayments in date order to work out
 * the credit pool, the 10% upkeep reserve and each partner's 30% share.
 * Maintenance costs are the farm expenses tagged with this asset.
 */
export function assetLedger(asset: RevenueAsset, expenses: Expense[] = []): AssetLedger {
  const events: { date: string; order: string; sale?: AssetSalesEntry; repayment?: AssetRepayment }[] =
    [];
  for (const sale of asset.salesEntries) {
    events.push({ date: sale.date, order: sale.loggedAt, sale });
  }
  for (const repayment of asset.creditRepayments) {
    events.push({ date: repayment.date, order: repayment.id, repayment });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.order.localeCompare(b.order));

  let creditRemaining = round2(Math.max(0, asset.initialCredit));
  let creditPool = 0;
  let ownerEarned = 0;
  let partner1Earned = 0;
  let partner2Earned = 0;
  let maintenanceEarned = 0;
  let totalTakings = 0;
  const allocations: AssetAllocation[] = [];

  for (const event of events) {
    if (event.repayment) {
      const applied = round2(Math.min(creditRemaining, Math.max(0, event.repayment.amount)));
      creditRemaining = round2(creditRemaining - applied);
      creditPool = round2(Math.max(0, creditPool - applied));
      continue;
    }
    const sale = event.sale;
    if (!sale) continue;
    const amount = round2(Math.max(0, sale.actual));
    totalTakings = round2(totalTakings + amount);
    if (creditRemaining > 0) {
      creditPool = round2(creditPool + amount);
      allocations.push({
        entryId: sale.id,
        split: false,
        credit: amount,
        owner: 0,
        partner1: 0,
        partner2: 0,
        maintenance: 0,
      });
      continue;
    }
    const split = splitAssetProceeds(amount);
    ownerEarned = round2(ownerEarned + split.owner);
    partner1Earned = round2(partner1Earned + split.partner1);
    partner2Earned = round2(partner2Earned + split.partner2);
    maintenanceEarned = round2(maintenanceEarned + split.maintenance);
    allocations.push({
      entryId: sale.id,
      split: true,
      credit: 0,
      owner: split.owner,
      partner1: split.partner1,
      partner2: split.partner2,
      maintenance: split.maintenance,
    });
  }

  const maintenanceSpent = round2(
    expenses
      .filter(
        (expense) =>
          expense.assetId === asset.id &&
          expense.assetKind !== "credit" &&
          expenseApproved(expense),
      )
      .reduce((sum, expense) => sum + expense.amount, 0),
  );
  const loaned = round2(asset.loanTopUps.reduce((sum, topUp) => sum + topUp.amount, 0));
  const paidFor = (role: AssetPayoutRole) =>
    round2(
      asset.payouts
        .filter((payout) => payout.role === role)
        .reduce((sum, payout) => sum + payout.amount, 0),
    );

  return {
    creditRemaining,
    creditRepaid: round2(Math.max(0, asset.initialCredit) - creditRemaining),
    creditPool: round2(Math.max(0, creditPool)),
    maintenanceReserve: round2(maintenanceEarned + loaned - maintenanceSpent),
    maintenanceEarned,
    maintenanceSpent,
    loaned,
    ownerEarned,
    partner1Earned,
    partner2Earned,
    ownerPaid: paidFor("owner"),
    partner1Paid: paidFor("partner1"),
    partner2Paid: paidFor("partner2"),
    splitActive: creditRemaining <= 0,
    totalTakings,
    allocations,
  };
}

/** Monday of the week a date falls in, as YYYY-MM-DD. */
export function assetWeekStart(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  const value = new Date(year, month - 1, day);
  const weekday = (value.getDay() + 6) % 7;
  value.setDate(value.getDate() - weekday);
  const weekMonth = String(value.getMonth() + 1).padStart(2, "0");
  const weekDay = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${weekMonth}-${weekDay}`;
}

export function totalExpenses(expenses: Expense[]): number {
  return round2(expenses.reduce((total, expense) => total + expense.amount, 0));
}

/** Costs that have cleared owner review, used by wallets and dashboards. */
export function approvedExpenses(expenses: Expense[]): Expense[] {
  return expenses.filter(expenseApproved);
}

/* Staff work logs & customer orders --------------------------------------- */

export type OpsLogKind = "crop" | "sorting" | "training";

/** Crop health, sorting/packaging and training entries logged by permitted staff. */
export type OpsLogEntry = {
  id: string;
  kind: OpsLogKind;
  date: string;
  cropId: string;
  title: string;
  details: string;
  quantity: number;
  loggedBy: string;
  loggedAt: string;
};

export function newOpsLogEntry(input: Omit<OpsLogEntry, "id" | "loggedAt">): OpsLogEntry {
  return { ...input, id: newId("ops-log"), loggedAt: new Date().toISOString() };
}

/** A customer order taken by Sales & Accounts, with the phone number masked. */
export type CustomerOrder = {
  id: string;
  date: string;
  customerName: string;
  phone: string;
  cropId: string;
  boxes: number;
  note: string;
  loggedBy: string;
  loggedAt: string;
};

export function newCustomerOrder(
  input: Omit<CustomerOrder, "id" | "loggedAt">,
): CustomerOrder {
  return { ...input, id: newId("order"), loggedAt: new Date().toISOString() };
}

/** Hide all but the first three and last two digits of a phone number. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, "");
  if (digits.length <= 5) return digits ? "•••••" : "—";
  return `${digits.slice(0, 3)}${"•".repeat(Math.max(3, digits.length - 5))}${digits.slice(-2)}`;
}

export function expensesByBranch(
  expenses: Expense[],
  branches: Branch[],
): { branchId: string; name: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    totals.set(expense.branchId, round2((totals.get(expense.branchId) ?? 0) + expense.amount));
  }
  return branches
    .map((branch) => ({
      branchId: branch.id,
      name: branch.name,
      total: totals.get(branch.id) ?? 0,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** Whole-percent share of a total, safe when the total is zero. */
export function percentOf(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function expensesByCategory(expenses: Expense[]): { category: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    totals.set(expense.category, round2((totals.get(expense.category) ?? 0) + expense.amount));
  }
  return [...totals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
}

/** Profit after operational costs. */
export function netProfit(salesTotal: number, expenses: Expense[]): number {
  return round2(salesTotal - totalExpenses(expenses));
}

/* Poultry ----------------------------------------------------------------- */

/** A crate of eggs holds 30 by default; the sale form can change it per sale. */
export const DEFAULT_EGGS_PER_CRATE = 30;

/** One poultry sale: crates of eggs sold to a customer, cash or on credit. */
export type PoultrySale = {
  id: string;
  customerName: string;
  customerContact: string;
  /** Crates sold. */
  crates: number;
  /** Eggs in each crate, normally 30. */
  eggsPerCrate: number;
  /** Cedis charged per crate. */
  pricePerCrate: number;
  cashAmount: number;
  creditAmount: number;
  /** Poultry location that logged this sale. */
  branchId: string;
  /** Batch the eggs came from, when the farm tracks batches. */
  batch?: string;
  dateSold: string;
  receiptNumber: number;
  notes: string;
  loggedAt: string;
};

export type PoultrySaleInput = Omit<
  PoultrySale,
  "id" | "loggedAt" | "creditAmount" | "receiptNumber"
>;

export function poultrySaleTotal(
  sale: Pick<PoultrySale, "crates" | "pricePerCrate">,
): number {
  return round2(Math.max(0, sale.crates) * Math.max(0, sale.pricePerCrate ?? 0));
}

export function poultryEggs(sale: Pick<PoultrySale, "crates" | "eggsPerCrate">): number {
  return Math.max(0, Math.floor(sale.crates)) * Math.max(0, Math.floor(sale.eggsPerCrate));
}

export function newPoultrySale(input: PoultrySaleInput, receiptNumber: number): PoultrySale {
  const crates = Math.max(0, Math.floor(input.crates));
  const eggsPerCrate = Math.max(1, Math.floor(input.eggsPerCrate || DEFAULT_EGGS_PER_CRATE));
  const pricePerCrate = Math.max(0, round2(input.pricePerCrate));
  const total = round2(crates * pricePerCrate);
  const cashAmount = round2(Math.min(Math.max(0, input.cashAmount), total));
  return {
    ...input,
    crates,
    eggsPerCrate,
    pricePerCrate,
    cashAmount,
    creditAmount: round2(Math.max(0, total - cashAmount)),
    notes: input.notes.trim(),
    id: newId("poultry-sale"),
    receiptNumber,
    loggedAt: new Date().toISOString(),
  };
}

export type PoultrySalesSummary = {
  totalSales: number;
  totalCash: number;
  totalCredit: number;
  crates: number;
  eggs: number;
  count: number;
};

export function poultrySalesSummary(sales: PoultrySale[]): PoultrySalesSummary {
  return sales.reduce<PoultrySalesSummary>(
    (summary, sale) => ({
      totalSales: round2(summary.totalSales + poultrySaleTotal(sale)),
      totalCash: round2(summary.totalCash + sale.cashAmount),
      totalCredit: round2(summary.totalCredit + sale.creditAmount),
      crates: summary.crates + Math.max(0, Math.floor(sale.crates)),
      eggs: summary.eggs + poultryEggs(sale),
      count: summary.count + 1,
    }),
    { totalSales: 0, totalCash: 0, totalCredit: 0, crates: 0, eggs: 0, count: 0 },
  );
}

/** Bird mortality and eggs damaged in transit or storage. */
export type PoultryLogKind = "mortality" | "damaged-eggs";

export type PoultryLogEntry = {
  id: string;
  kind: PoultryLogKind;
  date: string;
  /** Birds lost, or eggs damaged, depending on the kind. */
  count: number;
  /** Free-text explanation kept with the entry. */
  comment: string;
  branchId: string;
  /** Batch the loss belongs to, so each batch keeps its own bird count. */
  batch?: string;
  loggedAt: string;
};

export type PoultryLogInput = Omit<PoultryLogEntry, "id" | "loggedAt">;

export function newPoultryLog(input: PoultryLogInput): PoultryLogEntry {
  return {
    ...input,
    count: Math.max(0, Math.floor(input.count)),
    comment: input.comment.trim(),
    batch: input.batch?.trim() || undefined,
    id: newId("poultry-log"),
    loggedAt: new Date().toISOString(),
  };
}

export function poultryLogLabel(kind: PoultryLogKind): string {
  return kind === "mortality" ? "Bird mortality" : "Damaged eggs";
}

/** A poultry cost; the item is picked from the farm's growing item list. */
export type PoultryExpense = {
  id: string;
  item: string;
  amount: number;
  datePurchased: string;
  notes: string;
  branchId: string;
  /** Optional batch label, shared with birds sold so both sides line up. */
  batch?: string;
  /** Set when the cost is a repayment of one recorded poultry loan. */
  capitalId?: string;
  loggedAt: string;
};

export type PoultryExpenseInput = Omit<PoultryExpense, "id" | "loggedAt">;

export function newPoultryExpense(input: PoultryExpenseInput): PoultryExpense {
  return {
    ...input,
    item: input.item.trim(),
    amount: Math.max(0, round2(input.amount)),
    notes: input.notes.trim(),
    id: newId("poultry-expense"),
    loggedAt: new Date().toISOString(),
  };
}

/** Expense item that pays a recorded owner or lender loan back. */
export const POULTRY_LOAN_REPAYMENT_ITEM = "Loan repayment";

export const DEFAULT_POULTRY_EXPENSE_ITEMS = [
  "Feed",
  "Vaccine",
  "Crates",
  POULTRY_LOAN_REPAYMENT_ITEM,
];

export function totalPoultryExpenses(expenses: PoultryExpense[]): number {
  return round2(expenses.reduce((total, expense) => total + expense.amount, 0));
}

/* Poultry owner capital & loans -------------------------------------------- */

/** Owner money put into the poultry business: outright investment or a loan. */
export type PoultryCapitalKind = "investment" | "loan";

export type PoultryCapital = {
  id: string;
  kind: PoultryCapitalKind;
  /** Owner, investor or lender the money came from. */
  name: string;
  amount: number;
  date: string;
  /** What the money was used for. */
  purpose: string;
  notes: string;
  branchId: string;
  loggedAt: string;
};

export type PoultryCapitalInput = Omit<PoultryCapital, "id" | "loggedAt">;

export function newPoultryCapital(input: PoultryCapitalInput): PoultryCapital {
  return {
    ...input,
    kind: input.kind === "loan" ? "loan" : "investment",
    name: input.name.trim() || "Owner",
    amount: Math.max(0, round2(input.amount)),
    purpose: input.purpose.trim(),
    notes: input.notes.trim(),
    id: newId("poultry-capital"),
    loggedAt: new Date().toISOString(),
  };
}

export function poultryCapitalKindLabel(kind: PoultryCapitalKind): string {
  return kind === "loan" ? "Loan" : "Owner investment";
}

/** Everything repaid against one loan, taken from the poultry expense ledger. */
export function poultryCapitalRepaid(
  capitalId: string,
  expenses: PoultryExpense[],
): number {
  return round2(
    expenses
      .filter((expense) => expense.capitalId === capitalId)
      .reduce((total, expense) => total + expense.amount, 0),
  );
}

/** What is still owed on one loan after every recorded repayment. */
export function poultryCapitalOutstanding(
  capital: PoultryCapital,
  expenses: PoultryExpense[],
): number {
  return round2(Math.max(0, capital.amount - poultryCapitalRepaid(capital.id, expenses)));
}

export type PoultryCapitalSummary = {
  /** Owner investments, which are not repaid. */
  invested: number;
  /** Loans received from the owner or outside lenders. */
  loaned: number;
  repaid: number;
  outstanding: number;
};

export function poultryCapitalSummary(
  capitals: PoultryCapital[],
  expenses: PoultryExpense[],
): PoultryCapitalSummary {
  return capitals.reduce<PoultryCapitalSummary>(
    (summary, capital) => {
      const repaid = poultryCapitalRepaid(capital.id, expenses);
      return {
        invested:
          capital.kind === "investment"
            ? round2(summary.invested + capital.amount)
            : summary.invested,
        loaned:
          capital.kind === "loan" ? round2(summary.loaned + capital.amount) : summary.loaned,
        repaid: round2(summary.repaid + repaid),
        outstanding:
          capital.kind === "loan"
            ? round2(summary.outstanding + Math.max(0, capital.amount - repaid))
            : summary.outstanding,
      };
    },
    { invested: 0, loaned: 0, repaid: 0, outstanding: 0 },
  );
}

/* Poultry locations & batches --------------------------------------------- */

/** One poultry farm, location or team. Poultry records are scoped to one. */
export type PoultryLocation = {
  id: string;
  name: string;
};

export const DEFAULT_POULTRY_LOCATIONS: PoultryLocation[] = [
  { id: "main-poultry", name: "Main poultry farm" },
];

/** A batch of birds on a poultry location, with its own flock and schedule. */
export type PoultryBatch = {
  id: string;
  name: string;
  /** Day 1 of this batch, as YYYY-MM-DD. Empty until it is set. */
  hatchDate: string;
  /** Birds placed on day 1; feed and task totals scale from this figure. */
  birds: number;
  breed: string;
  /** Poultry location that owns this batch. */
  locationId: string;
};

export function newPoultryBatch(
  name: string,
  input: Partial<PoultryFlock> = {},
  locationId = "",
): PoultryBatch {
  return {
    id: newId("poultry-batch"),
    name: name.trim() || "New batch",
    hatchDate: input.hatchDate ?? "",
    birds: Math.max(0, Math.floor(input.birds ?? DEFAULT_POULTRY_FLOCK.birds)),
    breed: input.breed?.trim() || DEFAULT_POULTRY_FLOCK.breed,
    locationId,
  };
}

/** The flock shape the daily plan functions understand. */
export function poultryBatchFlock(batch: PoultryBatch): PoultryFlock {
  return { hatchDate: batch.hatchDate, birds: batch.birds, breed: batch.breed };
}

export const POULTRY_BATCH_CHECK_PREFIX = "batch|";

/** Daily task completion key that also names the batch it belongs to. */
export function poultryBatchTaskCheckKey(
  batchId: string,
  date: string,
  taskKey: string,
): string {
  return `${POULTRY_BATCH_CHECK_PREFIX}${batchId}|${date}|${taskKey}`;
}

/* Poultry flock, daily care schedule & bird sales ------------------------- */

/** The flock the daily feed and medical tasks are generated for. */
export type PoultryFlock = {
  /** Day 1 of the birds, as YYYY-MM-DD. Empty until the owner sets it. */
  hatchDate: string;
  /** Birds placed on day 1; feed and task totals scale from this figure. */
  birds: number;
  breed: string;
};

export const DEFAULT_POULTRY_FLOCK: PoultryFlock = {
  hatchDate: "",
  birds: 250,
  breed: "Essar Layers",
};

/** Age of the flock on a date, counting the hatch date as day 1. */
export function flockDay(hatchDate: string, date: string): number | null {
  if (!hatchDate || !date) return null;
  const [hatchYear, hatchMonth, hatchDatePart] = hatchDate.split("-").map(Number);
  const [year, month, dayPart] = date.split("-").map(Number);
  if (!hatchYear || !hatchMonth || !hatchDatePart || !year || !month || !dayPart) return null;
  const hatch = Date.UTC(hatchYear, hatchMonth - 1, hatchDatePart);
  const current = Date.UTC(year, month - 1, dayPart);
  return Math.floor((current - hatch) / DAY_MS) + 1;
}

const FEED_GRAMS_STARTER = [12, 15, 20, 25, 30, 35];
const FEED_GRAMS_GROWER = [40, 45, 50, 55, 60, 65, 70, 75, 80, 85];

/** Grams of feed per bird per day for a week of the flock's life. */
export function poultryFeedGrams(week: number): number {
  const value = Math.max(1, Math.floor(week));
  if (value <= 6) return FEED_GRAMS_STARTER[value - 1];
  if (value <= 16) return FEED_GRAMS_GROWER[value - 7];
  if (value === 17) return 90;
  if (value <= 21) return 100 + (value - 18) * 5;
  return 120;
}

export function poultryFeedStage(week: number): string {
  if (week <= 6) return "Starter feed";
  if (week <= 16) return "Grower feed";
  if (week === 17) return "Pre-layer feed";
  return "Layer feed";
}

export type PoultryFeedPlan = {
  day: number;
  week: number;
  gramsPerBird: number;
  /** Feed for the current flock size, in kilograms. */
  dailyKg: number;
  weeklyKg: number;
  stage: string;
};

/** Today's feed target for the flock, scaled to the birds still on the farm. */
export function poultryFeedPlan(
  flock: PoultryFlock,
  birds: number,
  date: string,
): PoultryFeedPlan | null {
  const day = flockDay(flock.hatchDate, date);
  if (day === null || day <= 0) return null;
  const week = Math.floor((day - 1) / 7) + 1;
  const gramsPerBird = poultryFeedGrams(week);
  const dailyKg = round2((gramsPerBird * Math.max(0, birds)) / 1000);
  return {
    day,
    week,
    gramsPerBird,
    dailyKg,
    weeklyKg: round2(dailyKg * 7),
    stage: poultryFeedStage(week),
  };
}

/** Birds still on the farm: starting flock less mortality and birds sold. */
export function poultryBirdsAlive(
  flock: PoultryFlock,
  logs: PoultryLogEntry[],
  birdSales: PoultryBirdSale[],
): number {
  const lost = logs
    .filter((entry) => entry.kind === "mortality")
    .reduce((total, entry) => total + entry.count, 0);
  const sold = birdSales.reduce((total, sale) => total + sale.birds, 0);
  return Math.max(0, Math.floor(flock.birds) - lost - sold);
}

/** One sale of live or spent birds out of the flock. */
export type PoultryBirdSale = {
  id: string;
  birds: number;
  /** Cedis charged per bird. */
  pricePerBird: number;
  customerName: string;
  customerContact: string;
  /** Optional batch label, shared with poultry expenses. */
  batch: string;
  dateSold: string;
  notes: string;
  receiptNumber: number;
  branchId: string;
  loggedAt: string;
};

export type PoultryBirdSaleInput = Omit<
  PoultryBirdSale,
  "id" | "loggedAt" | "receiptNumber"
>;

export function poultryBirdSaleTotal(
  sale: Pick<PoultryBirdSale, "birds" | "pricePerBird">,
): number {
  return round2(Math.max(0, sale.birds) * Math.max(0, sale.pricePerBird ?? 0));
}

export function newPoultryBirdSale(
  input: PoultryBirdSaleInput,
  receiptNumber: number,
): PoultryBirdSale {
  return {
    ...input,
    birds: Math.max(0, Math.floor(input.birds)),
    pricePerBird: Math.max(0, round2(input.pricePerBird)),
    customerName: input.customerName.trim(),
    customerContact: input.customerContact.trim(),
    batch: input.batch.trim(),
    notes: input.notes.trim(),
    id: newId("poultry-bird-sale"),
    receiptNumber,
    loggedAt: new Date().toISOString(),
  };
}

export type PoultryBirdSalesSummary = {
  birds: number;
  total: number;
  count: number;
};

export function poultryBirdSalesSummary(sales: PoultryBirdSale[]): PoultryBirdSalesSummary {
  return sales.reduce<PoultryBirdSalesSummary>(
    (summary, sale) => ({
      birds: summary.birds + sale.birds,
      total: round2(summary.total + poultryBirdSaleTotal(sale)),
      count: summary.count + 1,
    }),
    { birds: 0, total: 0, count: 0 },
  );
}

/* Daily care tasks -------------------------------------------------------- */

export type PoultryCareKind =
  | "vaccine"
  | "medication"
  | "deworming"
  | "management"
  | "water";

export type PoultryCareTask = {
  /** Stable id for the task; the completion key adds the date. */
  key: string;
  title: string;
  detail: string;
  kind: PoultryCareKind;
  /** Anti-stress is given after this task. */
  antiStress: boolean;
};

const COCCI_DAYS = new Set([
  9, 10, 11, 16, 17, 18, 23, 24, 25, 30, 31, 32, 36, 37, 38, 43, 44, 45, 50, 51, 52, 58, 59,
  60, 64, 65, 66, 72, 73, 74, 78, 79, 80, 86, 87, 88, 92, 93, 94, 99, 100, 101, 107, 108, 109,
]);

function careTask(
  key: string,
  title: string,
  detail: string,
  kind: PoultryCareKind,
  antiStress = false,
): PoultryCareTask {
  return { key, title, detail, kind, antiStress };
}

/** Every vaccination, medication and management task scheduled for one day. */
export function poultryCareTasks(day: number): PoultryCareTask[] {
  if (day <= 0) return [];
  const tasks: PoultryCareTask[] = [];

  if (day <= 5) {
    tasks.push(
      careTask(
        `glucose-day-${day}`,
        day === 1 ? "Glucose + antibiotic + vitamins" : "Glucose + antibiotic + vitamins (day " + day + " of 5)",
        day === 1
          ? "Start the days 1–5 water programme: glucose, antibiotic and vitamins."
          : "Continue the days 1–5 water programme: glucose, antibiotic and vitamins.",
        "medication",
      ),
    );
  }
  if (day === 6) {
    tasks.push(
      careTask("plain-water-6", "Plain water", "No medication today.", "water"),
    );
  }
  if (day === 7) {
    tasks.push(
      careTask(
        "gumboro-1",
        "1st Gumboro vaccine",
        "Give the first Gumboro dose, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 14) {
    tasks.push(
      careTask(
        "newcastle-hb1",
        "1st Newcastle HB1 vaccine",
        "Give the first Newcastle HB1 dose, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 21) {
    tasks.push(
      careTask(
        "gumboro-2",
        "2nd Gumboro vaccine",
        "Intermediate plus GM 97, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 27) {
    tasks.push(
      careTask(
        "deworm-1",
        "Deworming",
        "First deworming course; give anti-stress afterwards.",
        "deworming",
        true,
      ),
    );
  }
  if (day === 28) {
    tasks.push(
      careTask(
        "newcastle-lasota-1",
        "2nd Newcastle (LaSota) vaccine",
        "Give LaSota, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 56) {
    tasks.push(
      careTask(
        "fowl-pox-1",
        "1st Fowl Pox vaccine",
        "Give the first Fowl Pox dose, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 70) {
    tasks.push(
      careTask(
        "newcastle-lasota-2",
        "2nd Newcastle (LaSota) vaccine",
        "Give LaSota, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 82) {
    tasks.push(
      careTask(
        "deworm-2",
        "Deworming",
        "Second deworming course; give anti-stress afterwards.",
        "deworming",
        true,
      ),
    );
  }
  if (day === 84) {
    tasks.push(
      careTask(
        "fowl-pox-2",
        "2nd Fowl Pox vaccine",
        "Give the second Fowl Pox dose, then anti-stress.",
        "vaccine",
        true,
      ),
    );
  }
  if (day === 105) {
    tasks.push(
      careTask(
        "debeak",
        "Debeaking",
        "Recommended at 8 or 15 weeks (or day 4); give anti-stress after.",
        "management",
        true,
      ),
    );
  }
  if (day === 112) {
    tasks.push(
      careTask(
        "newcastle-newcavac",
        "3rd Newcastle vaccine (Newcavac)",
        "Third NCD dose, then anti-stress. Boost every 2 months from here.",
        "vaccine",
        true,
      ),
    );
  }
  if (COCCI_DAYS.has(day)) {
    tasks.push(
      careTask(
        "coccidiostat",
        "Coccidiostat course",
        "Sulphur, amprolium or toltrazuril in the water.",
        "medication",
      ),
    );
  }

  if (day > 112) {
    if ((day - 112) % 60 === 0) {
      tasks.push(
        careTask(
          "ncd-booster",
          "Newcastle booster (NCD)",
          "Repeat the NCD vaccine every 2 months, then anti-stress.",
          "vaccine",
          true,
        ),
      );
    }
    if (day >= 142 && (day - 142) % 60 === 0) {
      tasks.push(
        careTask(
          "deworm-booster",
          "Deworming",
          "Routine deworming every 2 months; give anti-stress afterwards.",
          "deworming",
          true,
        ),
      );
    }
    if (day >= 127 && (day - 127) % 60 === 0) {
      tasks.push(
        careTask(
          "ectoparasite-check",
          "Ectoparasite check",
          "Check for lice, fleas, mites and ticks; delouse if needed, then anti-stress.",
          "management",
        ),
      );
    }
  }

  return tasks;
}

/** Completion key for one task on one date. */
export function poultryTaskCheckKey(date: string, taskKey: string): string {
  return `${date}|${taskKey}`;
}

export type PoultryDayPlan = {
  date: string;
  day: number;
  week: number;
  feed: PoultryFeedPlan;
  tasks: PoultryCareTask[];
};

/** Today's feed and medical plan, or null before the hatch date is set. */
export function poultryDayPlan(
  flock: PoultryFlock,
  birds: number,
  date: string,
): PoultryDayPlan | null {
  // Once every bird is sold or lost the flock's day is over: no feed or care
  // notification is raised for it again.
  if (birds <= 0) return null;
  const feed = poultryFeedPlan(flock, birds, date);
  if (!feed) return null;
  return { date, day: feed.day, week: feed.week, feed, tasks: poultryCareTasks(feed.day) };
}

/** Dates and tasks for the coming days, so the owner can plan ahead. */
export function poultryUpcomingPlan(
  flock: PoultryFlock,
  birds: number,
  from: string,
  daysAhead: number,
): PoultryDayPlan[] {
  const start = flockDay(flock.hatchDate, from);
  if (start === null) return [];
  const [year, month, dayPart] = from.split("-").map(Number);
  const plans: PoultryDayPlan[] = [];
  for (let offset = 0; offset < daysAhead; offset += 1) {
    const value = new Date(year, month - 1, dayPart + offset);
    const key = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate(),
    ).padStart(2, "0")}`;
    const plan = poultryDayPlan(flock, birds, key);
    if (plan) plans.push(plan);
  }
  return plans;
}

/* Fish farm --------------------------------------------------------------- */

/** The two arms of the fish farm: breeding and raising to market size. */
export type FishDivision = "hatchery" | "grow-out";

export const FISH_DIVISIONS: { id: FishDivision; label: string; icon: string }[] = [
  { id: "hatchery", label: "Hatchery", icon: "🥚" },
  { id: "grow-out", label: "Grow-out", icon: "🐟" },
];

export const DEFAULT_FISH_TYPES = ["Catfish", "Tilapia"];

/** Tilapia are sex-reversed with a hormone; catfish are counted by brood stock. */
export function fishTypeIsTilapia(fishType: string): boolean {
  return fishType.trim().toLowerCase() === "tilapia";
}

/**
 * Catfish egg estimate: one third of the total female weight × 500 eggs a
 * kilogram. The weight is entered in grams, so it is converted to kilograms
 * before the 500-egg rate is applied. Eggs are counted in whole numbers.
 */
export function fishEggEstimate(totalFemaleWeightGrams: number): number {
  const kilograms = Math.max(0, totalFemaleWeightGrams) / 1000;
  return Math.max(0, Math.floor((kilograms / 3) * 500));
}

/**
 * One reminder rule, with its own message. A rule either fires on a fixed day
 * after the batch start (day 7, day 21…), on chosen weekdays, or on a
 * recurring number of days from the start.
 */
export type FishNotificationRule = {
  /** Days after the batch start date; also the anchor day for the other modes. */
  day: number;
  /** Weekdays it repeats on (0 = Sunday). Empty means this is not a weekday rule. */
  days?: number[];
  /** Repeat every N days from the start date. 1 or less means no interval. */
  intervalDays?: number;
  /** What this particular reminder should say. */
  message: string;
};

export type FishRuleMode = "age" | "weekdays" | "interval";

const FISH_WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** How many days ahead a recurring reminder is expanded into dates. */
export const FISH_REMINDER_HORIZON_DAYS = 365;

/** Which of the three schedule styles a rule uses. */
export function fishRuleMode(rule: FishNotificationRule): FishRuleMode {
  const days = Array.isArray(rule.days)
    ? rule.days.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    : [];
  if (days.length > 0) return "weekdays";
  const interval = Math.floor(Number(rule.intervalDays) || 0);
  if (interval > 1) return "interval";
  return "age";
}

/** "Day 7", "Mon, Thu" or "Every 14 days", for the editor and the ledger. */
export function fishRuleDescription(rule: FishNotificationRule): string {
  const mode = fishRuleMode(rule);
  if (mode === "weekdays") {
    return (rule.days ?? [])
      .slice()
      .sort((a, b) => a - b)
      .map((day) => FISH_WEEKDAY_SHORT[day] ?? String(day))
      .join(", ");
  }
  if (mode === "interval") {
    return `Every ${Math.max(2, Math.floor(Number(rule.intervalDays)))} days`;
  }
  return `Day ${Math.floor(Number(rule.day))}`;
}

function isoWeekday(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return -1;
  return new Date(year, month - 1, day).getDay();
}

/** The concrete dates a rule fires on, counted from the batch start date. */
export function fishRuleOccurrences(
  rule: FishNotificationRule,
  startDate: string,
  horizonDays = FISH_REMINDER_HORIZON_DAYS,
): { date: string; day: number }[] {
  if (!startDate) return [];
  const mode = fishRuleMode(rule);
  if (mode === "age") {
    const day = Math.floor(Number(rule.day));
    if (!Number.isFinite(day) || day < 0) return [];
    return [{ date: addIsoDays(startDate, day), day }];
  }
  const horizon = Math.min(3650, Math.max(1, Math.floor(horizonDays)));
  if (mode === "interval") {
    const interval = Math.max(2, Math.floor(Number(rule.intervalDays)));
    const dates: { date: string; day: number }[] = [];
    for (let offset = 0; offset <= horizon; offset += interval) {
      dates.push({ date: addIsoDays(startDate, offset), day: offset });
    }
    return dates;
  }
  const weekdays = (rule.days ?? []).filter(
    (day) => Number.isInteger(day) && day >= 0 && day <= 6,
  );
  const dates: { date: string; day: number }[] = [];
  for (let offset = 0; offset <= horizon; offset += 1) {
    const date = addIsoDays(startDate, offset);
    if (date && weekdays.includes(isoWeekday(date))) dates.push({ date, day: offset });
  }
  return dates;
}

/** One reminder rule, tolerant of older saves and of partially typed input. */
export function parseFishNotificationRules(value: unknown): FishNotificationRule[] {
  if (!Array.isArray(value)) return [];
  return normalizeFishNotifications(
    value.flatMap((entry): FishNotificationRule[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const raw = entry as Partial<FishNotificationRule>;
      const days = Array.isArray(raw.days)
        ? raw.days.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
        : [];
      const intervalDays = Math.floor(Number(raw.intervalDays) || 0);
      const day = Math.floor(Number(raw.day));
      return [
        {
          day: Number.isFinite(day) && day >= 0 ? day : days[0] ?? 2,
          ...(days.length > 0 ? { days } : {}),
          ...(intervalDays > 1 ? { intervalDays } : {}),
          message: typeof raw.message === "string" ? raw.message : "",
        },
      ];
    }),
  );
}

/** Add whole days to a YYYY-MM-DD date, staying on the calendar (no UTC drift). */
export function addIsoDays(date: string, days: number): string {
  const [year, month, dayPart] = date.split("-").map(Number);
  if (!year || !month || !dayPart) return "";
  const value = new Date(year, month - 1, dayPart + Math.floor(days));
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
    value.getDate(),
  ).padStart(2, "0")}`;
}

/** One hatchery batch: brood stock, hatching dates and its own reminders. */
export type FishHatcheryBatch = {
  id: string;
  name: string;
  /** Fish type name, normally Catfish or Tilapia, or one the farm added. */
  fishType: string;
  /** Catfish: total weight of the females used, in grams. */
  femaleWeightGrams: number;
  /** Catfish: number of females used. */
  femaleCount: number;
  /** Catfish: hatching commencement date. Tilapia: hatching date. */
  startDate: string;
  /** Tilapia only: optional hormone treatment date. */
  hormoneDate: string;
  /** Reminder days, each with the message that goes with it. */
  notifications: FishNotificationRule[];
  notes: string;
  loggedAt: string;
};

export type FishHatcheryBatchInput = Omit<FishHatcheryBatch, "id" | "loggedAt">;

export function fishBatchEstimatedEggs(
  batch: Pick<FishHatcheryBatch, "fishType" | "femaleWeightGrams">,
): number {
  return fishTypeIsTilapia(batch.fishType) ? 0 : fishEggEstimate(batch.femaleWeightGrams);
}

export function newFishHatcheryBatch(input: FishHatcheryBatchInput): FishHatcheryBatch {
  return {
    ...input,
    name: input.name.trim() || "Hatchery batch",
    fishType: input.fishType.trim() || DEFAULT_FISH_TYPES[0],
    femaleWeightGrams: Math.max(0, Math.round(input.femaleWeightGrams)),
    femaleCount: Math.max(0, Math.floor(input.femaleCount)),
    hormoneDate: fishTypeIsTilapia(input.fishType) ? input.hormoneDate : "",
    notifications: normalizeFishNotifications(input.notifications),
    notes: input.notes.trim(),
    id: newId("fish-hatchery-batch"),
    loggedAt: new Date().toISOString(),
  };
}

export type FishNotification = {
  batchId: string;
  batchName: string;
  fishType: string;
  /** Date the reminder falls on, as YYYY-MM-DD. */
  date: string;
  /** Days after the batch start date. */
  day: number;
  message: string;
};

/** Every reminder this hatchery batch will raise, in date order. */
export function fishBatchNotifications(
  batch: FishHatcheryBatch,
  horizonDays = FISH_REMINDER_HORIZON_DAYS,
): FishNotification[] {
  if (!batch.startDate) return [];
  return batch.notifications
    .flatMap((rule) =>
      fishRuleOccurrences(rule, batch.startDate, horizonDays).map((occurrence) => ({
        batchId: batch.id,
        batchName: batch.name,
        fishType: batch.fishType,
        date: occurrence.date,
        day: occurrence.day,
        message: rule.message.trim() || `${batch.name} hatchery reminder`,
      })),
    )
    .filter((entry) => entry.date)
    .sort((a, b) => a.date.localeCompare(b.date) || a.day - b.day);
}

/**
 * Keep one rule per schedule, with the last message typed for it. Older saves
 * only carried a fixed day, which stays a fixed-day rule.
 */
export function normalizeFishNotifications(
  rules: FishNotificationRule[],
): FishNotificationRule[] {
  const bySchedule = new Map<string, FishNotificationRule>();
  for (const rule of rules) {
    if (!rule || typeof rule !== "object") continue;
    const message = typeof rule.message === "string" ? rule.message.trim() : "";
    const mode = fishRuleMode(rule);
    if (mode === "weekdays") {
      const days = [...new Set(rule.days ?? [])]
        .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
        .sort((a, b) => a - b);
      bySchedule.set(`weekdays:${days.join("-")}`, { day: days[0], days, message });
    } else if (mode === "interval") {
      const intervalDays = Math.min(365, Math.max(2, Math.floor(Number(rule.intervalDays))));
      bySchedule.set(`interval:${intervalDays}`, { day: intervalDays, intervalDays, message });
    } else {
      const day = Math.floor(Number(rule.day));
      if (!Number.isFinite(day) || day < 0) continue;
      bySchedule.set(`age:${day}`, { day, message });
    }
  }
  return [...bySchedule.values()];
}

/** Reminders that have come due, newest first, across every hatchery batch. */
export function fishNotificationsDue(
  batches: FishHatcheryBatch[],
  today: string,
): FishNotification[] {
  return batches
    .flatMap((batch) => fishBatchNotifications(batch))
    .filter((entry) => entry.date && entry.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The next reminders still to come, soonest first. */
export function fishNotificationsUpcoming(
  batches: FishHatcheryBatch[],
  today: string,
  limit = 10,
): FishNotification[] {
  return batches
    .flatMap((batch) => fishBatchNotifications(batch))
    .filter((entry) => entry.date && entry.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/** A grow-out pond or cage raising fingerlings to table size. */
export type FishGrowoutBatch = {
  id: string;
  name: string;
  fishType: string;
  /** Date the fingerlings were stocked, as YYYY-MM-DD. */
  stockedDate: string;
  /** Fingerlings stocked. */
  quantity: number;
  /** Reminder days counted from the stocking date, each with its own message. */
  notifications: FishNotificationRule[];
  notes: string;
  loggedAt: string;
};

export type FishGrowoutBatchInput = Omit<FishGrowoutBatch, "id" | "loggedAt">;

export function newFishGrowoutBatch(input: FishGrowoutBatchInput): FishGrowoutBatch {
  return {
    ...input,
    name: input.name.trim() || "Grow-out batch",
    fishType: input.fishType.trim() || DEFAULT_FISH_TYPES[0],
    quantity: Math.max(0, Math.floor(input.quantity)),
    notifications: normalizeFishNotifications(input.notifications),
    notes: input.notes.trim(),
    id: newId("fish-growout-batch"),
    loggedAt: new Date().toISOString(),
  };
}

/** Every reminder this grow-out batch will raise, in date order. */
export function fishGrowoutNotifications(
  batch: FishGrowoutBatch,
  horizonDays = FISH_REMINDER_HORIZON_DAYS,
): FishNotification[] {
  if (!batch.stockedDate) return [];
  return batch.notifications
    .flatMap((rule) =>
      fishRuleOccurrences(rule, batch.stockedDate, horizonDays).map((occurrence) => ({
        batchId: batch.id,
        batchName: batch.name,
        fishType: batch.fishType,
        date: occurrence.date,
        day: occurrence.day,
        message: rule.message.trim() || `${batch.name} grow-out reminder`,
      })),
    )
    .filter((entry) => entry.date)
    .sort((a, b) => a.date.localeCompare(b.date) || a.day - b.day);
}

/** The next grow-out reminders still to come, soonest first. */
export function fishGrowoutNotificationsUpcoming(
  batches: FishGrowoutBatch[],
  today: string,
  limit = 10,
): FishNotification[] {
  return batches
    .flatMap((batch) => fishGrowoutNotifications(batch))
    .filter((entry) => entry.date && entry.date > today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/** Fish are sold either by the piece or by weight. */
export type FishSaleUnit = "each" | "kg";

export function fishUnitLabel(unit: FishSaleUnit): string {
  return unit === "kg" ? "kg" : "fish";
}

/** One fish sale: a quantity at a unit price, paid in cash, credit or both. */
export type FishSale = {
  id: string;
  /** Hatchery sales are fingerlings; grow-out sales are table fish. */
  division: FishDivision;
  /** Batch the fish came from, when the farm tracks batches. */
  batchId: string;
  batchName: string;
  fishType: string;
  quantity: number;
  unit: FishSaleUnit;
  pricePerUnit: number;
  cashAmount: number;
  creditAmount: number;
  customerName: string;
  customerContact: string;
  dateSold: string;
  notes: string;
  receiptNumber: number;
  loggedAt: string;
};

export type FishSaleInput = Omit<FishSale, "id" | "loggedAt" | "creditAmount" | "receiptNumber">;

export function fishSaleTotal(sale: Pick<FishSale, "quantity" | "pricePerUnit">): number {
  return round2(Math.max(0, sale.quantity) * Math.max(0, sale.pricePerUnit ?? 0));
}

/** One fish buyer, with every purchase they made from a single arm. */
export type FishCustomerSummary = {
  key: string;
  name: string;
  contact: string;
  sales: FishSale[];
  total: number;
  cash: number;
  credit: number;
  lastPurchase: string;
};

/** Two fish sales belong to the same buyer when name and contact both match. */
export function fishCustomerKey(sale: Pick<FishSale, "customerName" | "customerContact">): string {
  const name = sale.customerName.trim().toLowerCase();
  const contact = sale.customerContact.trim().toLowerCase();
  return name || contact ? `${name}|${contact}` : "walk-in";
}

/** Groups fish sales by buyer so a client receipt can cover every purchase. */
export function groupFishSalesByCustomer(sales: FishSale[]): FishCustomerSummary[] {
  const groups = new Map<string, FishCustomerSummary>();
  for (const sale of sales) {
    const key = fishCustomerKey(sale);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        name: sale.customerName.trim() || "Walk-in customer",
        contact: sale.customerContact.trim(),
        sales: [],
        total: 0,
        cash: 0,
        credit: 0,
        lastPurchase: sale.dateSold,
      };
      groups.set(key, group);
    }
    group.sales.push(sale);
    group.total = round2(group.total + fishSaleTotal(sale));
    group.cash = round2(group.cash + sale.cashAmount);
    group.credit = round2(group.credit + sale.creditAmount);
    if (sale.dateSold > group.lastPurchase) group.lastPurchase = sale.dateSold;
  }
  return [...groups.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name),
  );
}

export function newFishSale(input: FishSaleInput, receiptNumber: number): FishSale {
  const quantity = Math.max(0, round2(input.quantity));
  const pricePerUnit = Math.max(0, round2(input.pricePerUnit));
  const total = round2(quantity * pricePerUnit);
  const cashAmount = round2(Math.min(Math.max(0, input.cashAmount), total));
  return {
    ...input,
    quantity,
    pricePerUnit,
    cashAmount,
    creditAmount: round2(Math.max(0, total - cashAmount)),
    customerName: input.customerName.trim(),
    customerContact: input.customerContact.trim(),
    notes: input.notes.trim(),
    unit: input.unit === "kg" ? "kg" : "each",
    id: newId("fish-sale"),
    receiptNumber,
    loggedAt: new Date().toISOString(),
  };
}

/** Apply an extra payment to a sale and keep the credit balance in step. */
export function withFishSalePayment(sale: FishSale, amount: number): FishSale {
  const total = fishSaleTotal(sale);
  const cashAmount = round2(Math.min(total, Math.max(0, sale.cashAmount) + Math.max(0, amount)));
  return { ...sale, cashAmount, creditAmount: round2(Math.max(0, total - cashAmount)) };
}

export type FishSalesSummary = {
  totalSales: number;
  totalCash: number;
  totalCredit: number;
  count: number;
};

export function fishSalesSummary(sales: FishSale[]): FishSalesSummary {
  return sales.reduce<FishSalesSummary>(
    (summary, sale) => ({
      totalSales: round2(summary.totalSales + fishSaleTotal(sale)),
      totalCash: round2(summary.totalCash + sale.cashAmount),
      totalCredit: round2(summary.totalCredit + sale.creditAmount),
      count: summary.count + 1,
    }),
    { totalSales: 0, totalCash: 0, totalCredit: 0, count: 0 },
  );
}

export const DEFAULT_FISH_EXPENSE_ITEMS = [
  "Fingerlings",
  "Fish feed",
  "Medication",
  "Pond maintenance",
  "Transport",
  "Labour",
];

/** A fish farm cost, optionally tied to one hatchery or grow-out batch. */
export type FishExpense = {
  id: string;
  item: string;
  amount: number;
  datePurchased: string;
  division: FishDivision;
  batchId: string;
  notes: string;
  loggedAt: string;
};

export type FishExpenseInput = Omit<FishExpense, "id" | "loggedAt">;

export function newFishExpense(input: FishExpenseInput): FishExpense {
  return {
    ...input,
    item: input.item.trim() || "Fish farm cost",
    amount: Math.max(0, round2(input.amount)),
    notes: input.notes.trim(),
    division: input.division === "grow-out" ? "grow-out" : "hatchery",
    id: newId("fish-expense"),
    loggedAt: new Date().toISOString(),
  };
}

export function totalFishExpenses(expenses: FishExpense[]): number {
  return round2(expenses.reduce((total, expense) => total + expense.amount, 0));
}
