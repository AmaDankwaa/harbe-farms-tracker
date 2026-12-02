import { DEFAULT_CROPS, NEW_CROP_EMOJI, type Crop } from "./crops";
import { defaultTargetsState, parseStoredTargetsConfig, type TargetsState, type TeamCheckIn } from "./targets";
import { parseFarmTasks, type FarmTask } from "./taskManager";
import { isMasterFarmName, parseMarketListings, type MarketListing } from "./monetization";
import {
  FEATURE_KEYS,
  defaultPermissionsForTitle,
  type PromotionEntry,
} from "./permissions";
import {
  DEFAULT_BRANCHES,
  DEFAULT_EGGS_PER_CRATE,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_FARM,
  DEFAULT_FISH_TYPES,
  DEFAULT_PLASTICS,
  DEFAULT_POULTRY_EXPENSE_ITEMS,
  DEFAULT_POULTRY_FLOCK,
  DEFAULT_POULTRY_LOCATIONS,
  DEFAULT_WALLET_CONFIG,
  FIRST_RECEIPT_NUMBER,
  WALLETS,
  createRecord,
  defaultRevenueAsset,
  defaultWalletForCategory,
  newId,
  normalizeFishNotifications,
  parseFishNotificationRules,
  round2,
  todayIso,
  type AnnualBonus,
  type AssetLoanTopUp,
  type AssetPayout,
  type AssetPayoutRole,
  type AssetRepayment,
  type AssetSalesEntry,
  type Branch,
  type CollectionEntry,
  type OpsLogKind,
  type FishExpense,
  type FishGrowoutBatch,
  type FishHatcheryBatch,
  type FishSale,
  type HatcheryBatch,
  type PoultryBatch,
  type PoultryBirdSale,
  type PoultryCapital,
  type PoultryExpense,
  type PoultryFlock,
  type PoultryLocation,
  type PoultryLogEntry,
  type PoultryLogKind,
  type PoultrySale,
  type CropRecord,
  type DiscardEntry,
  type Investment,
  type LossEntry,
  type Expense,
  type FarmProfile,
  type Payslip,
  type PlantingEntry,
  type PlasticType,
  type Records,
  type RevenueAsset,
  type Sale,
  type Staff,
  type OpsLogEntry,
  type CustomerOrder,
  type WalletConfig,
  type WalletId,
} from "./types";

export const STORAGE_KEY = "crop-tracker.v1";
const LEGACY_PLASTIC_ID = "standard-box";

export type StoredState = {
  crops: Crop[];
  activeCropId: string | null;
  branches: Branch[];
  activeBranchId: string | null;
  records: Records;
  plastics: PlasticType[];
  collections: CollectionEntry[];
  discards: DiscardEntry[];
  sales: Sale[];
  expenses: Expense[];
  expenseCategories: string[];
  wallets: WalletConfig;
  staff: Staff[];
  payslips: Payslip[];
  bonuses: AnnualBonus[];
  investments: Investment[];
  assets: RevenueAsset[];
  farm: FarmProfile;
  nextReceiptNumber: number;
  targets: TargetsState;
  /** Temporary 🛌 Owner Rest / Delegate Mode, never a permanent permission. */
  ownerRest: boolean;
  opsLogs: OpsLogEntry[];
  orders: CustomerOrder[];
  poultrySales: PoultrySale[];
  poultryLogs: PoultryLogEntry[];
  poultryExpenses: PoultryExpense[];
  poultryCapital: PoultryCapital[];
  poultryFlock: PoultryFlock;
  poultryBirdSales: PoultryBirdSale[];
  poultryBatches: PoultryBatch[];
  poultryLocations: PoultryLocation[];
  hatcheryBatches: HatcheryBatch[];
  /** Fish types the farm works with, always including Catfish and Tilapia. */
  fishTypes: string[];
  fishHatcheryBatches: FishHatcheryBatch[];
  fishGrowoutBatches: FishGrowoutBatch[];
  fishSales: FishSale[];
  fishExpenses: FishExpense[];
  /** `${date}|${taskKey}` for every daily task marked done. */
  poultryTaskChecks: string[];
  poultryExpenseItems: string[];
  /** Workspace-wide Pro unlock; false is the free tier. */
  isProFarm: boolean;
  /**
   * Persisted master-farm exemption. It is claimed once and then synced, so a
   * later rename can neither grant Pro nor take the master manager away.
   */
  masterFarm: boolean;
  /** When Pro was unlocked (purchase, Master PIN or master farm exemption). */
  proUnlockedAt: string | null;
  /** Every custom target and notification created in the manager. */
  customTasks: FarmTask[];
  /** Admin-managed listings shown on the public Supplies & Market tab. */
  marketListings: MarketListing[];
};

function toNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function parseCrops(value: unknown): Crop[] {
  if (!Array.isArray(value)) return DEFAULT_CROPS;
  const seen = new Set<string>();
  const crops: Crop[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<Crop>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    crops.push({
      id,
      name,
      emoji:
        typeof candidate.emoji === "string" && candidate.emoji.trim()
          ? candidate.emoji
          : NEW_CROP_EMOJI,
    });
  }
  return crops.length > 0 ? crops : DEFAULT_CROPS;
}

function parseBranches(value: unknown): Branch[] {
  if (!Array.isArray(value)) return DEFAULT_BRANCHES;
  const seen = new Set<string>();
  const branches: Branch[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<Branch>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    branches.push({ id, name });
  }
  return branches.length > 0 ? branches : DEFAULT_BRANCHES;
}

function parsePlastics(value: unknown): PlasticType[] {
  if (!Array.isArray(value)) return DEFAULT_PLASTICS;
  const seen = new Set<string>();
  const plastics: PlasticType[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<PlasticType>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    plastics.push({ id, name });
  }
  return plastics.length > 0 ? plastics : DEFAULT_PLASTICS;
}

function parseCollections(value: unknown): CollectionEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): CollectionEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<CollectionEntry>;
    const quantity = toNumber(candidate.quantity, 0);
    if (quantity <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : `collection-${Math.random()}`,
        plasticId: typeof candidate.plasticId === "string" ? candidate.plasticId : LEGACY_PLASTIC_ID,
        quantity,
        costPerBox: Math.max(0, round2(toNumber(candidate.costPerBox, 0))),
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseDiscards(value: unknown): DiscardEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): DiscardEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<DiscardEntry>;
    const quantity = toNumber(candidate.quantity, 0);
    if (quantity <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("discard"),
        plasticId: typeof candidate.plasticId === "string" ? candidate.plasticId : LEGACY_PLASTIC_ID,
        quantity,
        reasonId: typeof candidate.reasonId === "string" ? candidate.reasonId : "other",
        note: typeof candidate.note === "string" ? candidate.note : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseLossEntries(value: unknown): LossEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): LossEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<LossEntry>;
    const quantity = toNumber(candidate.quantity, 0);
    if (quantity <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("loss"),
        quantity,
        reasonId: typeof candidate.reasonId === "string" ? candidate.reasonId : "other",
        note: typeof candidate.note === "string" ? candidate.note : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

type LegacyBoxEntry = { boxes?: unknown; loggedAt?: unknown };

/** Boxes collected used to be stored per crop; move those logs into the shared inventory. */
function migrateLegacyBoxEntries(value: unknown): CollectionEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): CollectionEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as LegacyBoxEntry;
    const quantity = toNumber(candidate.boxes, 0);
    if (quantity <= 0) return [];
    return [
      {
        id: `collection-${Math.random()}`,
        plasticId: LEGACY_PLASTIC_ID,
        quantity,
        costPerBox: 0,
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePlantingEntries(value: unknown): PlantingEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): PlantingEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PlantingEntry>;
    const boxes = toNumber(candidate.boxesPlanted, 0);
    if (boxes <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : `planting-${Math.random()}`,
        plasticId:
          typeof candidate.plasticId === "string" ? candidate.plasticId : LEGACY_PLASTIC_ID,
        boxesPlanted: boxes,
        plantsPerBox: Math.max(1, toNumber(candidate.plantsPerBox, 4)),
        datePlanted: typeof candidate.datePlanted === "string" ? candidate.datePlanted : todayIso(),
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseRecord(value: unknown): CropRecord {
  const defaults = createRecord();
  if (typeof value !== "object" || value === null) return defaults;
  const candidate = value as Record<string, unknown> & Partial<CropRecord>;
  const entries = parsePlantingEntries(candidate.plantingEntries);

  // Earlier versions kept a single un-saved batch directly on the record.
  if (entries.length === 0) {
    const legacyBoxes = toNumber(candidate.boxesPlanted, 0);
    if (legacyBoxes > 0) {
      entries.push({
        id: `planting-${Math.random()}`,
        plasticId:
          typeof candidate.plasticId === "string" ? candidate.plasticId : LEGACY_PLASTIC_ID,
        boxesPlanted: legacyBoxes,
        plantsPerBox: Math.max(1, toNumber(candidate.plantsPerBox, 4)),
        datePlanted:
          typeof candidate.datePlanted === "string" ? candidate.datePlanted : todayIso(),
        loggedAt: new Date().toISOString(),
      });
    }
  }

  return {
    boxProtectorsInstalled: Math.max(0, toNumber(candidate.boxProtectorsInstalled, 0)),
    plantingEntries: entries,
    lossEntries: parseLossEntries(candidate.lossEntries),
  };
}

function parseSales(value: unknown, cropIds: Set<string>, branchIds: Set<string>): Sale[] {
  if (!Array.isArray(value)) return [];
  const sales: Sale[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<Sale>;
    const cropId = typeof candidate.cropId === "string" ? candidate.cropId : "";
    const quantity = toNumber(candidate.quantity, 0);
    if (!cropId || !cropIds.has(cropId) || quantity <= 0) continue;
    const cashAmount = Math.max(0, round2(toNumber(candidate.cashAmount, 0)));
    const creditAmount = Math.max(0, round2(toNumber(candidate.creditAmount, 0)));
    // Sales saved before cost-per-box existed get it from the old flat total.
    const unitPrice =
      typeof candidate.unitPrice === "number"
        ? Math.max(0, round2(candidate.unitPrice))
        : round2((cashAmount + creditAmount) / quantity);
    sales.push({
      id: typeof candidate.id === "string" ? candidate.id : newId("sale"),
      cropId,
      quantity,
      unitPrice,
      discount: Math.max(0, round2(toNumber(candidate.discount, 0))),
      vatRate: Math.max(0, toNumber(candidate.vatRate, 0)),
      cashAmount,
      creditAmount,
      branchId:
        typeof candidate.branchId === "string" && branchIds.has(candidate.branchId)
          ? candidate.branchId
          : "",
      dateSold:
        typeof candidate.dateSold === "string" && candidate.dateSold
          ? candidate.dateSold
          : todayIso(),
      customerName: typeof candidate.customerName === "string" ? candidate.customerName : "",
      customerContact:
        typeof candidate.customerContact === "string" ? candidate.customerContact : "",
      receiptNumber: Math.max(0, Math.floor(toNumber(candidate.receiptNumber, 0))),
      loggedAt:
        typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
    });
  }
  return sales;
}

function parseExpenses(value: unknown, _branchIds: Set<string>): Expense[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): Expense[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<Expense>;
    const amount = round2(toNumber(candidate.amount, 0));
    const category = typeof candidate.category === "string" ? candidate.category.trim() : "";
    if (amount <= 0 || !category) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("expense"),
        category,
        item: typeof candidate.item === "string" ? candidate.item : "",
        amount,
        datePurchased:
          typeof candidate.datePurchased === "string" && candidate.datePurchased
            ? candidate.datePurchased
            : todayIso(),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        // Poultry records carry their own location id, not a hydroponic branch.
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        walletId: parseWalletId(candidate.walletId, category),
        nutrient:
          typeof candidate.nutrient === "boolean"
            ? candidate.nutrient
            : category.toLowerCase().includes("nutrient"),
        assetId: typeof candidate.assetId === "string" ? candidate.assetId : undefined,
        assetKind:
          candidate.assetKind === "maintenance" || candidate.assetKind === "credit"
            ? candidate.assetKind
            : undefined,
        approval: candidate.approval === "pending" ? "pending" : "approved",
        submittedBy:
          typeof candidate.submittedBy === "string" ? candidate.submittedBy : undefined,
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseWalletId(value: unknown, category: string): WalletId {
  if (typeof value === "string" && WALLETS.some((wallet) => wallet.id === value)) {
    return value as WalletId;
  }
  return defaultWalletForCategory(category);
}

function parseWalletConfig(value: unknown): WalletConfig {
  if (typeof value !== "object" || value === null) return DEFAULT_WALLET_CONFIG;
  const candidate = value as Partial<WalletConfig>;
  const read = (key: keyof WalletConfig, max: number, fallback: number): number => {
    const raw = toNumber(candidate[key], fallback);
    return Math.min(max, Math.max(0, raw));
  };
  return {
    salaries: read("salaries", 100, DEFAULT_WALLET_CONFIG.salaries),
    reserve: read("reserve", 100, DEFAULT_WALLET_CONFIG.reserve),
    planting: read("planting", 100, DEFAULT_WALLET_CONFIG.planting),
    nutrientReserve: read("nutrientReserve", 100, DEFAULT_WALLET_CONFIG.nutrientReserve),
  };
}

function parseStaff(value: unknown, branchIds: Set<string>, fallbackBranchId: string): Staff[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const staff: Staff[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<Staff>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    staff.push({
      id,
      name,
      jobTitle: typeof candidate.jobTitle === "string" ? candidate.jobTitle : "",
      // Salary used to be a share of the wallet; those saves start at no figure and
      // go back through admin approval with a real monthly amount.
      monthlySalary: Math.max(0, round2(toNumber(candidate.monthlySalary, 0))),
      salaryStatus: candidate.salaryStatus === "approved" ? "approved" : "pending",
      specialPartner: candidate.specialPartner === true,
      permissions: parsePermissions(candidate.permissions, candidate.jobTitle ?? ""),
      promotionHistory: parsePromotionHistory(candidate.promotionHistory),
      branchId:
        typeof candidate.branchId === "string" && branchIds.has(candidate.branchId)
          ? candidate.branchId
          : fallbackBranchId,
      joinedAt:
        typeof candidate.joinedAt === "string" ? candidate.joinedAt : new Date().toISOString(),
    });
  }
  return staff;
}

function parseAssetAmounts(
  value: unknown,
  make: (id: string) => AssetRepayment | AssetLoanTopUp,
): (AssetRepayment | AssetLoanTopUp)[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): (AssetRepayment | AssetLoanTopUp)[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as { id?: unknown; amount?: unknown; date?: unknown; note?: unknown };
    const amount = round2(toNumber(candidate.amount, 0));
    if (amount <= 0) return [];
    const record = make(typeof candidate.id === "string" ? candidate.id : newId("asset-move"));
    return [
      {
        ...record,
        amount,
        date:
          typeof candidate.date === "string" && candidate.date ? candidate.date : todayIso(),
        note: typeof candidate.note === "string" ? candidate.note : "",
      },
    ];
  });
}

const ASSET_PAYOUT_ROLES: AssetPayoutRole[] = ["owner", "partner1", "partner2"];

function parseAssets(value: unknown): RevenueAsset[] {
  const fallback = [defaultRevenueAsset()];
  if (!Array.isArray(value) || value.length === 0) return fallback;
  const seen = new Set<string>();
  const assets: RevenueAsset[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<RevenueAsset>;
    const id = typeof candidate.id === "string" && candidate.id ? candidate.id : newId("asset");
    if (seen.has(id)) continue;
    seen.add(id);
    const salesEntries: AssetSalesEntry[] = Array.isArray(candidate.salesEntries)
      ? candidate.salesEntries.flatMap((sale): AssetSalesEntry[] => {
          if (typeof sale !== "object" || sale === null) return [];
          const record = sale as Partial<AssetSalesEntry>;
          const actual = round2(toNumber(record.actual, 0));
          if (actual <= 0) return [];
          return [
            {
              id: typeof record.id === "string" ? record.id : newId("asset-sale"),
              date:
                typeof record.date === "string" && record.date ? record.date : todayIso(),
              driverName: typeof record.driverName === "string" ? record.driverName : "",
              target: Math.max(0, round2(toNumber(record.target, 0))),
              actual,
              notes: typeof record.notes === "string" ? record.notes : "",
              loggedAt:
                typeof record.loggedAt === "string"
                  ? record.loggedAt
                  : new Date().toISOString(),
            },
          ];
        })
      : [];
    const payouts: AssetPayout[] = Array.isArray(candidate.payouts)
      ? candidate.payouts.flatMap((payout): AssetPayout[] => {
          if (typeof payout !== "object" || payout === null) return [];
          const record = payout as Partial<AssetPayout>;
          const amount = round2(toNumber(record.amount, 0));
          if (amount <= 0 || !ASSET_PAYOUT_ROLES.includes(record.role as AssetPayoutRole)) {
            return [];
          }
          return [
            {
              id: typeof record.id === "string" ? record.id : newId("asset-payout"),
              role: record.role as AssetPayoutRole,
              amount,
              date:
                typeof record.date === "string" && record.date ? record.date : todayIso(),
              note: typeof record.note === "string" ? record.note : "",
            },
          ];
        })
      : [];
    assets.push({
      id,
      name:
        typeof candidate.name === "string" && candidate.name.trim()
          ? candidate.name.trim()
          : "Aboboyaa cargo tricycle",
      emoji: typeof candidate.emoji === "string" && candidate.emoji ? candidate.emoji : "🛺",
      purchased: candidate.purchased === true,
      purchaseDate:
        typeof candidate.purchaseDate === "string" && candidate.purchaseDate
          ? candidate.purchaseDate
          : todayIso(),
      defaultDailyTarget: Math.max(0, round2(toNumber(candidate.defaultDailyTarget, 0))),
      initialCredit: Math.max(0, round2(toNumber(candidate.initialCredit, 0))),
      creditRepayments: parseAssetAmounts(candidate.creditRepayments, (repaymentId) => ({
        id: repaymentId,
        amount: 0,
        date: todayIso(),
        note: "",
      })) as AssetRepayment[],
      loanTopUps: parseAssetAmounts(candidate.loanTopUps, (topUpId) => ({
        id: topUpId,
        amount: 0,
        date: todayIso(),
        note: "",
      })) as AssetLoanTopUp[],
      payouts,
      salesEntries,
    });
  }
  return assets.length > 0 ? assets : fallback;
}

function parsePayslips(value: unknown): Payslip[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): Payslip[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<Payslip>;
    const staffId = typeof candidate.staffId === "string" ? candidate.staffId.trim() : "";
    const amount = round2(toNumber(candidate.amount, 0));
    if (!staffId || amount <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("payslip"),
        staffId,
        staffName: typeof candidate.staffName === "string" ? candidate.staffName : "",
        jobTitle: typeof candidate.jobTitle === "string" ? candidate.jobTitle : "",
        month: typeof candidate.month === "string" ? candidate.month : "",
        kind: candidate.kind === "bonus" ? "bonus" : "salary",
        label: typeof candidate.label === "string" ? candidate.label : "",
        percent: Math.max(0, toNumber(candidate.percent, 0)),
        monthlySalary: Math.max(0, round2(toNumber(candidate.monthlySalary, 0))),
        walletAvailable: round2(toNumber(candidate.walletAvailable, 0)),
        amount,
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        paidAt:
          typeof candidate.paidAt === "string" ? candidate.paidAt : new Date().toISOString(),
      },
    ];
  });
}

function parseBonuses(value: unknown): AnnualBonus[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): AnnualBonus[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<AnnualBonus>;
    const staffId = typeof candidate.staffId === "string" ? candidate.staffId.trim() : "";
    if (!staffId) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("bonus"),
        staffId,
        label: typeof candidate.label === "string" ? candidate.label : "Annual bonus",
        percent: Math.min(100, Math.max(0, toNumber(candidate.percent, 0))),
        year: Math.max(2000, Math.floor(toNumber(candidate.year, new Date().getFullYear()))),
        paidPayslipId:
          typeof candidate.paidPayslipId === "string" ? candidate.paidPayslipId : null,
      },
    ];
  });
}

function parseInvestments(value: unknown): Investment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): Investment[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<Investment>;
    const amount = round2(toNumber(candidate.amount, 0));
    const investor = typeof candidate.investor === "string" ? candidate.investor.trim() : "";
    if (amount <= 0 || !investor) return [];
    const repayments = Array.isArray(candidate.repayments)
      ? candidate.repayments.flatMap((repayment) => {
          if (typeof repayment !== "object" || repayment === null) return [];
          const record = repayment as Partial<Investment["repayments"][number]>;
          const paid = round2(toNumber(record.amount, 0));
          if (paid <= 0) return [];
          return [
            {
              id: typeof record.id === "string" ? record.id : newId("repayment"),
              amount: paid,
              date: typeof record.date === "string" ? record.date : todayIso(),
              note: typeof record.note === "string" ? record.note : "",
            },
          ];
        })
      : [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("investment"),
        investor,
        purpose: typeof candidate.purpose === "string" ? candidate.purpose : "",
        amount,
        dateInvested:
          typeof candidate.dateInvested === "string" && candidate.dateInvested
            ? candidate.dateInvested
            : todayIso(),
        repayWallet: parseWalletId(candidate.repayWallet, ""),
        repayments,
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

/** Stored custom categories are merged with the built-in list, keeping it unique. */
function parseExpenseCategories(value: unknown, expenses: Expense[]): string[] {
  const categories = new Set(DEFAULT_EXPENSE_CATEGORIES);
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) categories.add(entry.trim());
    }
  }
  for (const expense of expenses) categories.add(expense.category);
  return [...categories];
}

/**
 * Keep stored receipt numbers unique across every sale stream (hydroponics and
 * poultry share one counter), and number any sale that has none.
 */
function assignReceiptNumbers(...groups: { receiptNumber: number }[][]): number {
  const entries = groups.flat();
  const used = new Set<number>();
  let next = FIRST_RECEIPT_NUMBER;
  for (const entry of entries) {
    if (entry.receiptNumber >= FIRST_RECEIPT_NUMBER && !used.has(entry.receiptNumber)) {
      used.add(entry.receiptNumber);
      next = Math.max(next, entry.receiptNumber + 1);
    } else {
      entry.receiptNumber = 0;
    }
  }
  for (const entry of entries) {
    if (entry.receiptNumber === 0) {
      entry.receiptNumber = next;
      next += 1;
    }
  }
  return next;
}

function parseStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
}

function parseTargetsState(value: unknown): TargetsState {
  const fallback = defaultTargetsState();
  if (typeof value !== "object" || value === null) return fallback;
  const candidate = value as Partial<TargetsState>;
  return {
    config: parseStoredTargetsConfig(candidate.config, fallback.config),
    doneTasks: parseStringList(candidate.doneTasks),
    doneMilestones: parseStringList(candidate.doneMilestones),
    dismissed: parseStringList(candidate.dismissed),
    teamCheckIns: parseTeamCheckIns(candidate.teamCheckIns),
  };
}

function parseTeamCheckIns(value: unknown): TeamCheckIn[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): TeamCheckIn[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<TeamCheckIn>;
    if (!candidate.taskId || !candidate.staffId || !candidate.at) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("check-in"),
        taskId: candidate.taskId,
        weekKey: typeof candidate.weekKey === "string" ? candidate.weekKey : "",
        staffId: candidate.staffId,
        staffName: typeof candidate.staffName === "string" ? candidate.staffName : "Staff",
        kind: candidate.kind === "completed" ? "completed" : "present",
        at: candidate.at,
      },
    ];
  });
}

function parsePermissions(value: unknown, jobTitle: string) {
  if (typeof value !== "object" || value === null) {
    return defaultPermissionsForTitle(jobTitle);
  }
  const candidate = value as Record<string, unknown>;
  const permissions = defaultPermissionsForTitle(jobTitle);
  for (const key of FEATURE_KEYS) {
    if (typeof candidate[key] === "boolean") permissions[key] = candidate[key] as boolean;
  }
  return permissions;
}

function parsePromotionHistory(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PromotionEntry>;
    if (!candidate.effectiveDate || !candidate.newTitle) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("promotion"),
        effectiveDate: candidate.effectiveDate,
        recordedAt:
          typeof candidate.recordedAt === "string"
            ? candidate.recordedAt
            : new Date().toISOString(),
        previousTitle: typeof candidate.previousTitle === "string" ? candidate.previousTitle : "",
        newTitle: candidate.newTitle,
        previousSalary: Math.max(0, round2(toNumber(candidate.previousSalary, 0))),
        newSalary: Math.max(0, round2(toNumber(candidate.newSalary, 0))),
        previousPartner: candidate.previousPartner === true,
        partner: candidate.partner === true,
        note: typeof candidate.note === "string" ? candidate.note : "",
        updatedBy: typeof candidate.updatedBy === "string" ? candidate.updatedBy : "Founder/Owner",
      },
    ];
  });
}

function parseOpsLogs(value: unknown): OpsLogEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): OpsLogEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<OpsLogEntry>;
    if (!candidate.title || !candidate.kind) return [];
    const kind: OpsLogKind =
      candidate.kind === "sorting" || candidate.kind === "training" ? candidate.kind : "crop";
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("ops-log"),
        kind,
        date: typeof candidate.date === "string" ? candidate.date : todayIso(),
        cropId: typeof candidate.cropId === "string" ? candidate.cropId : "",
        title: candidate.title,
        details: typeof candidate.details === "string" ? candidate.details : "",
        quantity: Math.max(0, round2(toNumber(candidate.quantity, 0))),
        loggedBy: typeof candidate.loggedBy === "string" ? candidate.loggedBy : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseOrders(value: unknown): CustomerOrder[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): CustomerOrder[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<CustomerOrder>;
    if (!candidate.customerName) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("order"),
        date: typeof candidate.date === "string" ? candidate.date : todayIso(),
        customerName: candidate.customerName,
        phone: typeof candidate.phone === "string" ? candidate.phone : "",
        cropId: typeof candidate.cropId === "string" ? candidate.cropId : "",
        boxes: Math.max(0, round2(toNumber(candidate.boxes, 0))),
        note: typeof candidate.note === "string" ? candidate.note : "",
        loggedBy: typeof candidate.loggedBy === "string" ? candidate.loggedBy : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePoultrySales(value: unknown, _branchIds: Set<string>): PoultrySale[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): PoultrySale[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PoultrySale>;
    const crates = Math.max(0, Math.floor(toNumber(candidate.crates, 0)));
    if (crates <= 0) return [];
    const pricePerCrate = Math.max(0, round2(toNumber(candidate.pricePerCrate, 0)));
    const total = round2(crates * pricePerCrate);
    const cashAmount = round2(Math.min(Math.max(0, toNumber(candidate.cashAmount, 0)), total));
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("poultry-sale"),
        customerName:
          typeof candidate.customerName === "string" ? candidate.customerName : "",
        customerContact:
          typeof candidate.customerContact === "string" ? candidate.customerContact : "",
        crates,
        eggsPerCrate: Math.max(
          1,
          Math.floor(toNumber(candidate.eggsPerCrate, DEFAULT_EGGS_PER_CRATE)),
        ),
        pricePerCrate,
        cashAmount,
        creditAmount: round2(Math.max(0, total - cashAmount)),
        // Poultry records carry their own location id, not a hydroponic branch.
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        dateSold:
          typeof candidate.dateSold === "string" && candidate.dateSold
            ? candidate.dateSold
            : todayIso(),
        receiptNumber: Math.max(0, Math.floor(toNumber(candidate.receiptNumber, 0))),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePoultryLogs(value: unknown, _branchIds: Set<string>): PoultryLogEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): PoultryLogEntry[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PoultryLogEntry>;
    const count = Math.max(0, Math.floor(toNumber(candidate.count, 0)));
    if (count <= 0) return [];
    const kind: PoultryLogKind = candidate.kind === "damaged-eggs" ? "damaged-eggs" : "mortality";
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("poultry-log"),
        kind,
        date:
          typeof candidate.date === "string" && candidate.date ? candidate.date : todayIso(),
        count,
        comment: typeof candidate.comment === "string" ? candidate.comment : "",
        // Poultry records carry their own location id, not a hydroponic branch.
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        batch: typeof candidate.batch === "string" && candidate.batch ? candidate.batch : undefined,
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePoultryExpenses(value: unknown, _branchIds: Set<string>): PoultryExpense[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): PoultryExpense[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PoultryExpense>;
    const item = typeof candidate.item === "string" ? candidate.item.trim() : "";
    const amount = round2(toNumber(candidate.amount, 0));
    if (!item || amount <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("poultry-expense"),
        item,
        amount,
        datePurchased:
          typeof candidate.datePurchased === "string" && candidate.datePurchased
            ? candidate.datePurchased
            : todayIso(),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        // Poultry records carry their own location id, not a hydroponic branch.
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        batch:
          typeof candidate.batch === "string" && candidate.batch.trim()
            ? candidate.batch.trim()
            : undefined,
        capitalId:
          typeof candidate.capitalId === "string" && candidate.capitalId
            ? candidate.capitalId
            : undefined,
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePoultryCapital(value: unknown, _branchIds: Set<string>): PoultryCapital[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): PoultryCapital[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PoultryCapital>;
    const amount = round2(toNumber(candidate.amount, 0));
    if (amount <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("poultry-capital"),
        kind: candidate.kind === "loan" ? "loan" : "investment",
        name:
          typeof candidate.name === "string" && candidate.name.trim()
            ? candidate.name.trim()
            : "Owner",
        amount,
        date: typeof candidate.date === "string" && candidate.date ? candidate.date : todayIso(),
        purpose: typeof candidate.purpose === "string" ? candidate.purpose : "",
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        // Poultry records carry their own location id, not a hydroponic branch.
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePoultryFlock(value: unknown): PoultryFlock {
  if (typeof value !== "object" || value === null) return DEFAULT_POULTRY_FLOCK;
  const candidate = value as Partial<PoultryFlock>;
  return {
    hatchDate:
      typeof candidate.hatchDate === "string" && candidate.hatchDate
        ? candidate.hatchDate
        : "",
    birds: Math.max(0, Math.floor(toNumber(candidate.birds, DEFAULT_POULTRY_FLOCK.birds))),
    breed:
      typeof candidate.breed === "string" && candidate.breed.trim()
        ? candidate.breed.trim()
        : DEFAULT_POULTRY_FLOCK.breed,
  };
}

function parsePoultryBirdSales(value: unknown, _branchIds: Set<string>): PoultryBirdSale[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): PoultryBirdSale[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<PoultryBirdSale>;
    const birds = Math.max(0, Math.floor(toNumber(candidate.birds, 0)));
    if (birds <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("poultry-bird-sale"),
        birds,
        pricePerBird: Math.max(0, round2(toNumber(candidate.pricePerBird, 0))),
        customerName:
          typeof candidate.customerName === "string" ? candidate.customerName : "",
        customerContact:
          typeof candidate.customerContact === "string" ? candidate.customerContact : "",
        batch: typeof candidate.batch === "string" ? candidate.batch : "",
        dateSold:
          typeof candidate.dateSold === "string" && candidate.dateSold
            ? candidate.dateSold
            : todayIso(),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        receiptNumber: Math.max(0, Math.floor(toNumber(candidate.receiptNumber, 0))),
        // Poultry records carry their own location id, not a hydroponic branch.
        branchId: typeof candidate.branchId === "string" ? candidate.branchId : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parsePoultryLocations(value: unknown): PoultryLocation[] {
  if (!Array.isArray(value)) return DEFAULT_POULTRY_LOCATIONS;
  const seen = new Set<string>();
  const locations: PoultryLocation[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<PoultryLocation>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    locations.push({ id, name });
  }
  return locations.length > 0 ? locations : DEFAULT_POULTRY_LOCATIONS;
}

/** Batches used to be plain names; older documents are upgraded here. */
function parsePoultryBatches(value: unknown): PoultryBatch[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const batches: PoultryBatch[] = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const name = entry.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      batches.push({
        id: `poultry-batch-${batches.length + 1}`,
        name,
        hatchDate: "",
        birds: DEFAULT_POULTRY_FLOCK.birds,
        breed: DEFAULT_POULTRY_FLOCK.breed,
        locationId: "",
      });
      continue;
    }
    if (typeof entry !== "object" || entry === null) continue;
    const candidate = entry as Partial<PoultryBatch>;
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!name || seen.has(name)) continue;
    seen.add(name);
    batches.push({
      id: typeof candidate.id === "string" ? candidate.id : newId("poultry-batch"),
      name,
      hatchDate: typeof candidate.hatchDate === "string" ? candidate.hatchDate : "",
      birds: Math.max(0, Math.floor(toNumber(candidate.birds, DEFAULT_POULTRY_FLOCK.birds))),
      breed:
        typeof candidate.breed === "string" && candidate.breed.trim()
          ? candidate.breed.trim()
          : DEFAULT_POULTRY_FLOCK.breed,
      locationId: typeof candidate.locationId === "string" ? candidate.locationId : "",
    });
  }
  return batches;
}

function parseHatcheryBatches(value: unknown): HatcheryBatch[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): HatcheryBatch[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<HatcheryBatch>;
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!name) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("hatchery-batch"),
        name,
        dateSet: typeof candidate.dateSet === "string" ? candidate.dateSet : todayIso(),
        eggsSet: Math.max(0, Math.floor(toNumber(candidate.eggsSet, 0))),
        chicksHatched: Math.max(0, Math.floor(toNumber(candidate.chicksHatched, 0))),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseFishTypes(value: unknown): string[] {
  const types = new Set(DEFAULT_FISH_TYPES);
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) types.add(entry.trim());
    }
  }
  return [...types];
}

function parseFishHatcheryBatches(value: unknown): FishHatcheryBatch[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): FishHatcheryBatch[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<FishHatcheryBatch> & {
      femaleWeightKg?: unknown;
      notificationDays?: unknown;
      notificationMessage?: unknown;
    };
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!name) return [];
    // Reminders used to be a list of days plus one shared message; each day
    // now keeps its own content, so older documents are upgraded here.
    const legacyMessage =
      typeof candidate.notificationMessage === "string" ? candidate.notificationMessage : "";
    const legacyDays = Array.isArray(candidate.notificationDays)
      ? candidate.notificationDays
          .map((day) => Math.floor(toNumber(day, -1)))
          .filter((day) => day >= 0)
      : [];
    const rules = Array.isArray(candidate.notifications)
      ? parseFishNotificationRules(candidate.notifications)
      : legacyDays.map((day) => ({ day, message: legacyMessage }));
    // Weight used to be saved in kilograms; convert it to grams on load.
    const grams =
      candidate.femaleWeightGrams !== undefined
        ? toNumber(candidate.femaleWeightGrams, 0)
        : toNumber(candidate.femaleWeightKg, 0) * 1000;
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("fish-hatchery-batch"),
        name,
        fishType:
          typeof candidate.fishType === "string" && candidate.fishType.trim()
            ? candidate.fishType.trim()
            : DEFAULT_FISH_TYPES[0],
        femaleWeightGrams: Math.max(0, Math.round(grams)),
        femaleCount: Math.max(0, Math.floor(toNumber(candidate.femaleCount, 0))),
        startDate: typeof candidate.startDate === "string" ? candidate.startDate : "",
        hormoneDate: typeof candidate.hormoneDate === "string" ? candidate.hormoneDate : "",
        notifications: normalizeFishNotifications(rules),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseFishGrowoutBatches(value: unknown): FishGrowoutBatch[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): FishGrowoutBatch[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<FishGrowoutBatch>;
    const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
    if (!name) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("fish-growout-batch"),
        name,
        fishType:
          typeof candidate.fishType === "string" && candidate.fishType.trim()
            ? candidate.fishType.trim()
            : DEFAULT_FISH_TYPES[0],
        stockedDate: typeof candidate.stockedDate === "string" ? candidate.stockedDate : "",
        quantity: Math.max(0, Math.floor(toNumber(candidate.quantity, 0))),
        notifications: parseFishNotificationRules(candidate.notifications),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseFishSales(value: unknown): FishSale[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): FishSale[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<FishSale>;
    const quantity = Math.max(0, round2(toNumber(candidate.quantity, 0)));
    if (quantity <= 0) return [];
    const pricePerUnit = Math.max(0, round2(toNumber(candidate.pricePerUnit, 0)));
    const total = round2(quantity * pricePerUnit);
    const cashAmount = round2(Math.min(Math.max(0, toNumber(candidate.cashAmount, 0)), total));
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("fish-sale"),
        division: candidate.division === "grow-out" ? "grow-out" : "hatchery",
        batchId: typeof candidate.batchId === "string" ? candidate.batchId : "",
        batchName: typeof candidate.batchName === "string" ? candidate.batchName : "",
        fishType:
          typeof candidate.fishType === "string" && candidate.fishType.trim()
            ? candidate.fishType.trim()
            : DEFAULT_FISH_TYPES[0],
        quantity,
        unit: candidate.unit === "kg" ? "kg" : "each",
        pricePerUnit,
        cashAmount,
        creditAmount: round2(Math.max(0, total - cashAmount)),
        customerName: typeof candidate.customerName === "string" ? candidate.customerName : "",
        customerContact:
          typeof candidate.customerContact === "string" ? candidate.customerContact : "",
        dateSold:
          typeof candidate.dateSold === "string" && candidate.dateSold
            ? candidate.dateSold
            : todayIso(),
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        receiptNumber: Math.max(0, Math.floor(toNumber(candidate.receiptNumber, 0))),
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

function parseFishExpenses(value: unknown): FishExpense[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): FishExpense[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const candidate = entry as Partial<FishExpense>;
    const amount = Math.max(0, round2(toNumber(candidate.amount, 0)));
    if (amount <= 0) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : newId("fish-expense"),
        item:
          typeof candidate.item === "string" && candidate.item.trim()
            ? candidate.item.trim()
            : "Fish farm cost",
        amount,
        datePurchased:
          typeof candidate.datePurchased === "string" && candidate.datePurchased
            ? candidate.datePurchased
            : todayIso(),
        division: candidate.division === "grow-out" ? "grow-out" : "hatchery",
        batchId: typeof candidate.batchId === "string" ? candidate.batchId : "",
        notes: typeof candidate.notes === "string" ? candidate.notes : "",
        loggedAt:
          typeof candidate.loggedAt === "string" ? candidate.loggedAt : new Date().toISOString(),
      },
    ];
  });
}

/** The selectable poultry expense items, always including feed, vaccine and crates. */
function parsePoultryExpenseItems(value: unknown): string[] {
  const items = new Set(DEFAULT_POULTRY_EXPENSE_ITEMS);
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) items.add(entry.trim());
    }
  }
  return [...items];
}

function parseFarm(value: unknown): FarmProfile {
  if (typeof value !== "object" || value === null) return DEFAULT_FARM;
  const candidate = value as Partial<FarmProfile>;
  return {
    name: typeof candidate.name === "string" ? candidate.name : DEFAULT_FARM.name,
    details: typeof candidate.details === "string" ? candidate.details : DEFAULT_FARM.details,
    phone: typeof candidate.phone === "string" ? candidate.phone : DEFAULT_FARM.phone,
    email: typeof candidate.email === "string" ? candidate.email : DEFAULT_FARM.email,
    location: typeof candidate.location === "string" ? candidate.location : DEFAULT_FARM.location,
    logo:
      typeof candidate.logo === "string" && candidate.logo.startsWith("data:image/")
        ? candidate.logo
        : null,
  };
}

export function defaultStoredState(): StoredState {
  return {
    crops: DEFAULT_CROPS,
    activeCropId: null,
    branches: DEFAULT_BRANCHES,
    activeBranchId: null,
    records: {},
    plastics: DEFAULT_PLASTICS,
    collections: [],
    discards: [],
    sales: [],
    expenses: [],
    expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
    wallets: DEFAULT_WALLET_CONFIG,
    staff: [],
    payslips: [],
    bonuses: [],
    investments: [],
    assets: [defaultRevenueAsset()],
    farm: DEFAULT_FARM,
    nextReceiptNumber: FIRST_RECEIPT_NUMBER,
    targets: defaultTargetsState(),
    ownerRest: false,
    opsLogs: [],
    orders: [],
    poultrySales: [],
    poultryLogs: [],
    poultryExpenses: [],
    poultryCapital: [],
    poultryFlock: DEFAULT_POULTRY_FLOCK,
    poultryBirdSales: [],
    poultryBatches: [],
    poultryLocations: DEFAULT_POULTRY_LOCATIONS,
    hatcheryBatches: [],
    fishTypes: DEFAULT_FISH_TYPES,
    fishHatcheryBatches: [],
    fishGrowoutBatches: [],
    fishSales: [],
    fishExpenses: [],
    poultryTaskChecks: [],
    poultryExpenseItems: DEFAULT_POULTRY_EXPENSE_ITEMS,
    isProFarm: false,
    masterFarm: false,
    proUnlockedAt: null,
    customTasks: [],
    marketListings: [],
  };
}

/**
 * Validate a stored or freshly synced document before it reaches the app. Sync
 * responses pass through the same parsers as localStorage data.
 */
export function normalizeState(parsed: unknown): StoredState {
  const fallback = defaultStoredState();
  if (typeof parsed !== "object" || parsed === null) return fallback;
  const data = parsed as Partial<StoredState> & Record<string, unknown>;

    const crops = parseCrops(data.crops);
    const branches = parseBranches(data.branches);
    const farm = parseFarm(data.farm);
    const branchIds = new Set(branches.map((branch) => branch.id));
    const fallbackBranchId = branches[0].id;
    const plastics = parsePlastics(data.plastics);
    const records: Records = {};
    const migrated: CollectionEntry[] = [];

    if (typeof data.records === "object" && data.records !== null) {
      for (const crop of crops) {
        const stored = (data.records as Records)[crop.id] as unknown;
        if (!stored) continue;
        records[crop.id] = parseRecord(stored);
        if (Array.isArray(data.collections)) continue;
        if (typeof stored === "object" && stored !== null) {
          migrated.push(...migrateLegacyBoxEntries((stored as { boxEntries?: unknown }).boxEntries));
        }
      }
    }

    const collections = Array.isArray(data.collections) ? parseCollections(data.collections) : migrated;
    const activeCropId =
      typeof data.activeCropId === "string" && crops.some((crop) => crop.id === data.activeCropId)
        ? data.activeCropId
        : null;

    const sales = parseSales(
      data.sales,
      new Set(crops.map((crop) => crop.id)),
      branchIds,
    );
    for (const sale of sales) if (!sale.branchId) sale.branchId = fallbackBranchId;
    const expenses = parseExpenses(data.expenses, branchIds);
    for (const expense of expenses) if (!expense.branchId) expense.branchId = fallbackBranchId;
    const staff = parseStaff(data.staff, branchIds, fallbackBranchId);
    const poultryLocations = parsePoultryLocations(data.poultryLocations);
    const defaultPoultryLocationId = poultryLocations[0].id;
    const poultrySales = parsePoultrySales(data.poultrySales, branchIds);
    for (const sale of poultrySales) {
      if (!sale.branchId || !poultryLocations.some((loc) => loc.id === sale.branchId)) {
        sale.branchId = defaultPoultryLocationId;
      }
    }
    const poultryBatches = parsePoultryBatches(data.poultryBatches);
    for (const batch of poultryBatches) {
      if (!batch.locationId || !poultryLocations.some((loc) => loc.id === batch.locationId)) {
        batch.locationId = defaultPoultryLocationId;
      }
    }
    const poultryBirdSales = parsePoultryBirdSales(data.poultryBirdSales, branchIds);
    const fishSales = parseFishSales(data.fishSales);
    const nextReceiptNumber = Math.max(
      assignReceiptNumbers(sales, poultrySales, poultryBirdSales, fishSales),
      Math.floor(toNumber(data.nextReceiptNumber, FIRST_RECEIPT_NUMBER)),
    );

    return {
      crops,
      activeCropId,
      branches,
      activeBranchId:
        typeof data.activeBranchId === "string" && branchIds.has(data.activeBranchId)
          ? data.activeBranchId
          : null,
      records,
      plastics,
      collections,
      discards: parseDiscards(data.discards),
      sales,
      expenses,
      expenseCategories: parseExpenseCategories(data.expenseCategories, expenses),
      wallets: parseWalletConfig(data.wallets),
      staff,
      payslips: parsePayslips(data.payslips),
      bonuses: parseBonuses(data.bonuses),
      investments: parseInvestments(data.investments),
      assets: parseAssets(data.assets),
      farm,
      nextReceiptNumber,
      targets: parseTargetsState(data.targets),
      ownerRest: data.ownerRest === true,
      opsLogs: parseOpsLogs(data.opsLogs),
      orders: parseOrders(data.orders),
      poultrySales,
      poultryLogs: parsePoultryLogs(data.poultryLogs, branchIds),
      poultryExpenses: parsePoultryExpenses(data.poultryExpenses, branchIds),
      poultryCapital: parsePoultryCapital(data.poultryCapital, branchIds),
      poultryFlock: parsePoultryFlock(data.poultryFlock),
      poultryBirdSales,
      poultryBatches,
      poultryLocations,
      hatcheryBatches: parseHatcheryBatches(data.hatcheryBatches),
      fishTypes: parseFishTypes(data.fishTypes),
      fishHatcheryBatches: parseFishHatcheryBatches(data.fishHatcheryBatches),
      fishGrowoutBatches: parseFishGrowoutBatches(data.fishGrowoutBatches),
      fishSales,
      fishExpenses: parseFishExpenses(data.fishExpenses),
      poultryTaskChecks: parseStringList(data.poultryTaskChecks),
      poultryExpenseItems: parsePoultryExpenseItems(data.poultryExpenseItems),
      isProFarm: data.isProFarm === true,
      // Older documents never stored the flag: claim the master exemption from
      // the farm name exactly once. New documents always carry the flag, so a
      // rename afterwards has no effect on Pro access.
      masterFarm:
        data.masterFarm === true ||
        (data.masterFarm === undefined && isMasterFarmName(farm.name)),
      proUnlockedAt: typeof data.proUnlockedAt === "string" ? data.proUnlockedAt : null,
      customTasks: parseFarmTasks(data.customTasks),
      marketListings: parseMarketListings(data.marketListings),
    };
}

export function loadState(): StoredState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultStoredState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return defaultStoredState();
  }
}

export function saveState(state: StoredState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private mode, quota); the session still works in memory.
  }
}

/** True once this browser has any tracker data, so the demo seed is only used once. */
export function hasSavedState(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}
