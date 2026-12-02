import { useEffect, useMemo, useRef, useState } from "react";
import {
  AuthError,
  clearSession,
  createAccount as createStaffSignIn,
  fetchMe,
  listAccounts,
  loadSession,
  removeAccount,
  resetAccountPassword,
  linkGoogleAccount,
  saveSession,
  signOut,
  unlinkGoogleAccount,
  type AccountSummary,
  type AuthSession,
  type AuthUser,
  type FarmAccess,
} from "./auth";
import {
  NEW_CROP_EMOJI,
  findCrop,
  slugifyCropName,
  uniqueCropId,
  type Crop,
} from "./crops";
import {
  createStaffInvite,
  listStaffInvites,
  roleJobTitle,
  type StaffInvite,
} from "./invites";
import AdBannerSlot from "./components/AdBannerSlot";
import AdminSettingsPanel from "./components/AdminSettingsPanel";
import AdminTargets from "./components/AdminTargets";
import AllCropsProduction from "./components/AllCropsProduction";
import AllCropsSales from "./components/AllCropsSales";
import BoxPickupsTracker from "./components/BoxPickupsTracker";
import BranchSwitcher from "./components/BranchSwitcher";
import CreditPanel from "./components/CreditPanel";
import CustomerReceipts from "./components/CustomerReceipts";
import DashboardPanel from "./components/DashboardPanel";
import CropToggles from "./components/CropToggles";
import CropPanel from "./components/CropPanel";
import ExpensesPanel from "./components/ExpensesPanel";
import FarmSetupScreen from "./components/FarmSetupScreen";
import HarvestAlerts from "./components/HarvestStatus";
import InventoryPanel from "./components/InventoryPanel";
import LoginScreen, { PasswordChangeScreen } from "./components/LoginScreen";
import ReceiptModal from "./components/ReceiptModal";
import ReportModal from "./components/ReportModal";
import SalariesPanel from "./components/SalariesPanel";
import SalesPanel from "./components/SalesPanel";
import PoultryPanel, { POULTRY_TABS, type PoultryTab } from "./components/PoultryPanel";
import PoultryReceiptModal from "./components/PoultryReceiptModal";
import PoultryReportModal from "./components/PoultryReportModal";
import FishFarmPanel, { FISH_TABS, type FishTab } from "./components/FishFarmPanel";
import FishReceiptModal from "./components/FishReceiptModal";
import FishStatementModal from "./components/FishStatementModal";
import FarmPicker, { type FarmId } from "./components/FarmPicker";
import MarketPanel from "./components/MarketPanel";
import ProPaywallDialog from "./components/ProPaywallDialog";
import TaskManagerPanel from "./components/TaskManagerPanel";
import StaffDashboard from "./components/StaffDashboard";
import StatementModal from "./components/StatementModal";
import SyncBar from "./components/SyncBar";
import { completeBoxPickup, fetchBoxPickups, type BoxPickup } from "./pickups";
import { createSampleState } from "./sampleData";
import {
  defaultStoredState,
  hasSavedState,
  loadState,
  saveState,
  STORAGE_KEY,
  type StoredState,
} from "./storage";
import {
  loadSyncSettings,
  pullFarmState,
  pushAndPull,
  recordDeletedIds,
  recordRevivedIds,
  type SyncSettings,
} from "./sync";
import {
  EMPTY_PERMISSIONS,
  cumulativePermissions,
  defaultPermissionsForTitle,
  makePromotionEntry,
  onCompanyPayroll,
  permissionsForStaff,
  promotionNeeded,
  salaryForMonth,
  titleForMonth,
  type FeaturePermissions,
} from "./permissions";
import {
  canUnlockWithMasterPin,
  purchaseProTemplates,
  restoreProPurchase,
  type MarketListing,
} from "./monetization";
import {
  PRO_TEMPLATES,
  createTaskFromTemplate,
  type FarmTask,
  type TaskScope,
} from "./taskManager";
import { checkInGuardMessage, type TeamCheckInKind } from "./targets";
import {
  buildTasks,
  buildWeeklySeries,
  computeSnapshot,
  defaultTargetsState,
  programPosition,
  type FarmTargets,
  type TargetsState,
} from "./targets";
import {
  ASSET_CATEGORY,
  MAX_SPECIAL_PARTNERS,
  accraTodayIso,
  alreadyPaid,
  assetLedger,
  buildWalletLedger,
  completedSalesTotal,
  createRecord,
  formatCurrency,
  formatMonth,
  groupByCustomer,
  monthKey,
  newAnnualBonus,
  newAssetSalesEntry,
  newCollectionEntry,
  newCustomerOrder,
  newDiscardEntry,
  newOpsLogEntry,
  newExpense,
  newId,
  newInvestment,
  newLossEntry,
  newPlantingEntry,
  newFishExpense,
  newFishGrowoutBatch,
  newFishHatcheryBatch,
  newFishSale,
  newPoultryBatch,
  newPoultryBirdSale,
  newPoultryCapital,
  newPoultryExpense,
  newPoultryLog,
  newPoultrySale,
  newSale,
  nextStaffId,
  plantsRemaining,
  payrollAmount,
  percentOf,
  round2,
  salaryApproved,
  salaryPayable,
  salesSummary,
  todayIso,
  withFishSalePayment,
  withSaleInput,
  type AnnualBonus,
  type AssetPayoutRole,
  type Branch,
  type CollectionEntry,
  type CropRecord,
  type DiscardEntry,
  type DiscardInput,
  type Expense,
  type ExpenseInput,
  type FarmProfile,
  type Investment,
  type OpsLogEntry,
  type CustomerOrder,
  type InvestmentInput,
  type LossInput,
  type Payslip,
  type PlantingEntry,
  type FishExpenseInput,
  type FishGrowoutBatchInput,
  type FishHatcheryBatchInput,
  type FishSaleInput,
  type PoultryBatch,
  type PoultryBirdSaleInput,
  type PoultryCapitalInput,
  type PoultryExpenseInput,
  type PoultryFlock,
  type PoultryLocation,
  type PoultryLogInput,
  type PoultrySaleInput,
  type RevenueAsset,
  type PlasticType,
  type Records,
  type Sale,
  type SaleInput,
  type FishDivision,
  type Staff,
  type WalletConfig,
  groupFishSalesByCustomer,
} from "./types";

type CropTab =
  | "dashboard"
  | "targets"
  | "production"
  | "sales"
  | "credit"
  | "expenses"
  | "salaries";
type StatementMode = "receipt" | "proforma";
type AppModule = FarmId;

const MOBILE_TABS: { id: CropTab; label: string; icon: string }[] = [
  { id: "dashboard", label: "Home", icon: "◧" },
  { id: "targets", label: "Targets", icon: "◎" },
  { id: "production", label: "Grow", icon: "🌿" },
  { id: "sales", label: "Sales", icon: "₵" },
];

type StaffFormInput = {
  name: string;
  jobTitle: string;
  monthlySalary: number;
  branchId: string;
  permissions: FeaturePermissions;
  effectiveDate: string;
  promotionNote: string;
};

/** Ids that disappeared between two saves, shared so sync does not restore them. */
function removedIdsSince(before: StoredState, after: StoredState): string[] {
  const ids: string[] = [];
  const collections: (keyof StoredState)[] = [
    "crops",
    "branches",
    "plastics",
    "collections",
    "discards",
    "sales",
    "expenses",
    "staff",
    "payslips",
    "bonuses",
    "investments",
    "assets",
    "opsLogs",
    "orders",
    "poultrySales",
    "poultryLogs",
    "poultryExpenses",
    "poultryCapital",
    "poultryBirdSales",
    "poultryBatches",
    "poultryLocations",
    "fishHatcheryBatches",
    "fishGrowoutBatches",
    "fishSales",
    "fishExpenses",
    "customTasks",
    "marketListings",
  ];
  for (const key of collections) {
    const live = new Set(
      ((after[key] ?? []) as { id?: string }[]).map((item) => item?.id).filter(Boolean),
    );
    for (const item of (before[key] ?? []) as { id?: string }[]) {
      if (item?.id && !live.has(item.id)) ids.push(item.id);
    }
  }
  for (const [cropId, record] of Object.entries(before.records)) {
    const next = after.records[cropId];
    if (!next) {
      ids.push(cropId);
      continue;
    }
    const planting = new Set(next.plantingEntries.map((entry) => entry.id));
    for (const entry of record.plantingEntries) if (!planting.has(entry.id)) ids.push(entry.id);
    const losses = new Set(next.lossEntries.map((entry) => entry.id));
    for (const entry of record.lossEntries) if (!losses.has(entry.id)) ids.push(entry.id);
  }
  for (const asset of before.assets) {
    const next = after.assets.find((item) => item.id === asset.id);
    if (!next) {
      ids.push(asset.id);
      continue;
    }
    for (const key of ["salesEntries", "creditRepayments", "loanTopUps", "payouts"] as const) {
      const live = new Set(next[key].map((entry) => entry.id));
      for (const entry of asset[key]) if (!live.has(entry.id)) ids.push(entry.id);
    }
  }
  const checks = new Set(after.targets.teamCheckIns.map((check) => check.id));
  for (const check of before.targets.teamCheckIns) {
    if (!checks.has(check.id)) ids.push(check.id);
  }
  return ids;
}

/**
 * Puts deleted records back without touching anything saved since. Only the ids
 * that disappeared are restored, so an undo never throws away newer work.
 */
function withRestoredItems(before: StoredState, current: StoredState): StoredState {
  const dead = new Set(removedIdsSince(current, before));
  if (dead.size === 0) return current;

  function addBack<T extends { id: string }>(now: T[], old: T[]): T[] {
    const existing = new Set(now.map((item) => item.id));
    const restored = old.filter((item) => dead.has(item.id) && !existing.has(item.id));
    return restored.length > 0 ? [...now, ...restored] : now;
  }

  const records: Records = { ...current.records };
  for (const [cropId, oldRecord] of Object.entries(before.records)) {
    if (dead.has(cropId)) {
      records[cropId] = oldRecord;
      continue;
    }
    const live = records[cropId];
    if (!live) continue;
    records[cropId] = {
      ...live,
      plantingEntries: addBack(live.plantingEntries, oldRecord.plantingEntries),
      lossEntries: addBack(live.lossEntries, oldRecord.lossEntries),
    };
  }

  const assets = current.assets.map((asset) => {
    const old = before.assets.find((item) => item.id === asset.id);
    if (!old) return asset;
    return {
      ...asset,
      salesEntries: addBack(asset.salesEntries, old.salesEntries),
      creditRepayments: addBack(asset.creditRepayments, old.creditRepayments),
      loanTopUps: addBack(asset.loanTopUps, old.loanTopUps),
      payouts: addBack(asset.payouts, old.payouts),
    };
  });

  return {
    ...current,
    crops: addBack(current.crops, before.crops),
    branches: addBack(current.branches, before.branches),
    plastics: addBack(current.plastics, before.plastics),
    collections: addBack(current.collections, before.collections),
    discards: addBack(current.discards, before.discards),
    sales: addBack(current.sales, before.sales),
    expenses: addBack(current.expenses, before.expenses),
    staff: addBack(current.staff, before.staff),
    payslips: addBack(current.payslips, before.payslips),
    bonuses: addBack(current.bonuses, before.bonuses),
    investments: addBack(current.investments, before.investments),
    assets: addBack(assets, before.assets),
    opsLogs: addBack(current.opsLogs, before.opsLogs),
    orders: addBack(current.orders, before.orders),
    poultrySales: addBack(current.poultrySales, before.poultrySales),
    poultryLogs: addBack(current.poultryLogs, before.poultryLogs),
    poultryExpenses: addBack(current.poultryExpenses, before.poultryExpenses),
    poultryCapital: addBack(current.poultryCapital, before.poultryCapital),
    poultryBirdSales: addBack(current.poultryBirdSales, before.poultryBirdSales),
    poultryBatches: addBack(current.poultryBatches, before.poultryBatches),
    poultryLocations: addBack(current.poultryLocations, before.poultryLocations),
    fishHatcheryBatches: addBack(current.fishHatcheryBatches, before.fishHatcheryBatches),
    fishGrowoutBatches: addBack(current.fishGrowoutBatches, before.fishGrowoutBatches),
    fishSales: addBack(current.fishSales, before.fishSales),
    fishExpenses: addBack(current.fishExpenses, before.fishExpenses),
    customTasks: addBack(current.customTasks, before.customTasks),
    marketListings: addBack(current.marketListings, before.marketListings),
    targets: {
      ...current.targets,
      teamCheckIns: addBack(current.targets.teamCheckIns, before.targets.teamCheckIns),
    },
  };
}

export default function App() {
  // A new device starts with a clean farm so its first sync cannot push demo
  // records into the shared team copy. The sample farm stays behind its button.
  const [initial] = useState(() => (hasSavedState() ? loadState() : defaultStoredState()));
  const [crops, setCrops] = useState<Crop[]>(initial.crops);
  const [activeCropId, setActiveCropId] = useState<string | null>(initial.activeCropId);
  const [branches, setBranches] = useState<Branch[]>(initial.branches);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(initial.activeBranchId);
  const [records, setRecords] = useState(initial.records);
  const [plastics, setPlastics] = useState<PlasticType[]>(initial.plastics);
  const [collections, setCollections] = useState<CollectionEntry[]>(initial.collections);
  const [discards, setDiscards] = useState<DiscardEntry[]>(initial.discards);
  const [sales, setSales] = useState<Sale[]>(initial.sales);
  const [expenses, setExpenses] = useState<Expense[]>(initial.expenses);
  const [expenseCategories, setExpenseCategories] = useState<string[]>(
    initial.expenseCategories,
  );
  const [wallets, setWallets] = useState<WalletConfig>(initial.wallets);
  const [staff, setStaff] = useState<Staff[]>(initial.staff);
  const [payslips, setPayslips] = useState<Payslip[]>(initial.payslips);
  const [bonuses, setBonuses] = useState<AnnualBonus[]>(initial.bonuses);
  const [investments, setInvestments] = useState<Investment[]>(initial.investments);
  const [assets, setAssets] = useState<RevenueAsset[]>(initial.assets);
  const [targets, setTargets] = useState<TargetsState>(initial.targets);
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const [navOpen, setNavOpen] = useState(false);
  const [module, setModule] = useState<AppModule | null>(null);
  const [poultryTab, setPoultryTab] = useState<PoultryTab>("daily");
  const [activePoultryLocationId, setActivePoultryLocationId] = useState<string>(
    initial.poultryLocations[0]?.id ?? "",
  );
  const [poultryReceiptId, setPoultryReceiptId] = useState<string | null>(null);
  const [poultryReportOpen, setPoultryReportOpen] = useState(false);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [invitesError, setInvitesError] = useState<string | null>(null);
  const [invitesBusy, setInvitesBusy] = useState(false);
  const [ownerRest, setOwnerRest] = useState(initial.ownerRest);
  const [opsLogs, setOpsLogs] = useState<OpsLogEntry[]>(initial.opsLogs);
  const [orders, setOrders] = useState<CustomerOrder[]>(initial.orders);
  const [poultrySales, setPoultrySales] = useState(initial.poultrySales);
  const [poultryLogs, setPoultryLogs] = useState(initial.poultryLogs);
  const [poultryExpenses, setPoultryExpenses] = useState(initial.poultryExpenses);
  const [poultryCapital, setPoultryCapital] = useState(initial.poultryCapital);
  const [poultryFlock, setPoultryFlock] = useState(initial.poultryFlock);
  const [poultryBirdSales, setPoultryBirdSales] = useState(initial.poultryBirdSales);
  const [poultryBatches, setPoultryBatches] = useState<PoultryBatch[]>(initial.poultryBatches);
  const [poultryLocations, setPoultryLocations] = useState<PoultryLocation[]>(
    initial.poultryLocations,
  );
  /** Kept so older documents still round-trip; the hatchery now lives on the fish farm. */
  const [hatcheryBatches] = useState(initial.hatcheryBatches);
  const [fishTypes, setFishTypes] = useState<string[]>(initial.fishTypes);
  const [fishHatcheryBatches, setFishHatcheryBatches] = useState(initial.fishHatcheryBatches);
  const [fishGrowoutBatches, setFishGrowoutBatches] = useState(initial.fishGrowoutBatches);
  const [fishSales, setFishSales] = useState(initial.fishSales);
  const [fishExpenses, setFishExpenses] = useState(initial.fishExpenses);
  const [fishTab, setFishTab] = useState<FishTab>("hatchery");
  const [fishReceiptId, setFishReceiptId] = useState<string | null>(null);
  const [fishStatement, setFishStatement] = useState<{
    division: FishDivision;
    customerKey: string;
  } | null>(null);
  const [poultryTaskChecks, setPoultryTaskChecks] = useState<string[]>(
    initial.poultryTaskChecks,
  );
  const [poultryExpenseItems, setPoultryExpenseItems] = useState<string[]>(
    initial.poultryExpenseItems,
  );
  const [reportOpen, setReportOpen] = useState(false);
  const [isProFarm, setIsProFarm] = useState(initial.isProFarm);
  const [masterFarm, setMasterFarm] = useState(initial.masterFarm);
  const [proUnlockedAt, setProUnlockedAt] = useState<string | null>(initial.proUnlockedAt);
  const [customTasks, setCustomTasks] = useState<FarmTask[]>(initial.customTasks);
  const [marketListings, setMarketListings] = useState<MarketListing[]>(initial.marketListings);
  const [taskManagerOpen, setTaskManagerOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [adminSettingsOpen, setAdminSettingsOpen] = useState(false);
  const [proRequest, setProRequest] = useState<{
    reason: string;
    run: () => void;
    /** Reports only ever ask for the rewarded video; Pro tools also offer the purchase. */
    mode: "pro" | "ad";
  } | null>(null);
  const [undoNotice, setUndoNotice] = useState<{ label: string } | null>(null);
  const undoEntry = useRef<{ state: StoredState; label: string } | null>(null);
  const undoTimeout = useRef<number | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [syncSettings, setSyncSettings] = useState<SyncSettings>(() => loadSyncSettings());
  /** True after the first save, so the opening screen is not counted as an edit. */
  const hydrated = useRef(false);
  const previousSnapshot = useRef<StoredState>(initial);
  /** Bumped when another tab saves, so every permission reads the newest record. */
  const [liveRevision, setLiveRevision] = useState(0);
  /** Stops a received live update from being written straight back in a loop. */
  const skipNextSave = useRef(false);
  const [farm, setFarm] = useState<FarmProfile>(initial.farm);
  const [pickups, setPickups] = useState<BoxPickup[]>([]);
  const [pickupError, setPickupError] = useState<string | null>(null);
  const [pickupBusyId, setPickupBusyId] = useState<string | null>(null);
  const [nextReceiptNumber, setNextReceiptNumber] = useState(initial.nextReceiptNumber);
  const [cropTab, setCropTab] = useState<CropTab>("dashboard");
  const [receiptSaleId, setReceiptSaleId] = useState<string | null>(null);
  const [statementKey, setStatementKey] = useState<string | null>(null);
  const [statementMode, setStatementMode] = useState<StatementMode>("receipt");

  /** Everything this device holds, shared by local saves and the Sync button. */
  const snapshot = useMemo<StoredState>(
    () => ({
      crops,
      activeCropId,
      branches,
      activeBranchId,
      records,
      plastics,
      collections,
      discards,
      sales,
      expenses,
      expenseCategories,
      wallets,
      staff,
      payslips,
      bonuses,
      investments,
      assets,
      farm,
      nextReceiptNumber,
      targets,
      ownerRest,
      opsLogs,
      orders,
      poultrySales,
      poultryLogs,
      poultryExpenses,
      poultryCapital,
      poultryFlock,
      poultryBirdSales,
      poultryBatches,
      poultryLocations,
      hatcheryBatches,
      fishTypes,
      fishHatcheryBatches,
      fishGrowoutBatches,
      fishSales,
      fishExpenses,
      poultryTaskChecks,
      poultryExpenseItems,
      isProFarm,
      masterFarm,
      proUnlockedAt,
      customTasks,
      marketListings,
    }),
    [
      crops,
      activeCropId,
      branches,
      activeBranchId,
      records,
      plastics,
      collections,
      discards,
      sales,
      expenses,
      expenseCategories,
      wallets,
      staff,
      payslips,
      bonuses,
      investments,
      assets,
      farm,
      nextReceiptNumber,
      targets,
      ownerRest,
      opsLogs,
      orders,
      poultrySales,
      poultryLogs,
      poultryExpenses,
      poultryCapital,
      poultryFlock,
      poultryBirdSales,
      poultryBatches,
      poultryLocations,
      hatcheryBatches,
      fishTypes,
      fishHatcheryBatches,
      fishGrowoutBatches,
      fishSales,
      fishExpenses,
      poultryTaskChecks,
      poultryExpenseItems,
      isProFarm,
      masterFarm,
      proUnlockedAt,
      customTasks,
      marketListings,
    ],
  );

  /** Replace every live collection from one validated farm document. */
  function applyState(fresh: StoredState) {
    setCrops(fresh.crops);
    setActiveCropId(fresh.activeCropId);
    setBranches(fresh.branches);
    setActiveBranchId(fresh.activeBranchId);
    setRecords(fresh.records);
    setPlastics(fresh.plastics);
    setCollections(fresh.collections);
    setDiscards(fresh.discards);
    setSales(fresh.sales);
    setExpenses(fresh.expenses);
    setExpenseCategories(fresh.expenseCategories);
    setWallets(fresh.wallets);
    setStaff(fresh.staff);
    setPayslips(fresh.payslips);
    setBonuses(fresh.bonuses);
    setInvestments(fresh.investments);
    setAssets(fresh.assets);
    setTargets(fresh.targets);
    setFarm(fresh.farm);
    setNextReceiptNumber(fresh.nextReceiptNumber);
    setOwnerRest(fresh.ownerRest);
    setOpsLogs(fresh.opsLogs);
    setOrders(fresh.orders);
    setPoultrySales(fresh.poultrySales);
    setPoultryLogs(fresh.poultryLogs);
    setPoultryExpenses(fresh.poultryExpenses);
    setPoultryCapital(fresh.poultryCapital);
    setPoultryFlock(fresh.poultryFlock);
    setPoultryBirdSales(fresh.poultryBirdSales);
    setPoultryBatches(fresh.poultryBatches);
    setPoultryLocations(fresh.poultryLocations);
    setFishTypes(fresh.fishTypes);
    setFishHatcheryBatches(fresh.fishHatcheryBatches);
    setFishGrowoutBatches(fresh.fishGrowoutBatches);
    setFishSales(fresh.fishSales);
    setFishExpenses(fresh.fishExpenses);
    setPoultryTaskChecks(fresh.poultryTaskChecks);
    setPoultryExpenseItems(fresh.poultryExpenseItems);
    setIsProFarm(fresh.isProFarm);
    setMasterFarm(fresh.masterFarm);
    setProUnlockedAt(fresh.proUnlockedAt);
    setCustomTasks(fresh.customTasks);
    setMarketListings(fresh.marketListings);
    setLiveRevision((current) => current + 1);
  }

  /** Remembers the farm just before a delete so the removed records can return. */
  function captureUndo(label: string) {
    if (!isAdmin) return;
    undoEntry.current = { state: snapshot, label };
    setUndoNotice({ label });
    if (undoTimeout.current) window.clearTimeout(undoTimeout.current);
    undoTimeout.current = window.setTimeout(() => setUndoNotice(null), 20000);
  }

  /** Restores only what the last delete removed; newer entries are kept. */
  function undoLastDelete() {
    const entry = undoEntry.current;
    if (!entry) return;
    const restored = withRestoredItems(entry.state, snapshot);
    const revived = removedIdsSince(snapshot, entry.state);
    if (revived.length === 0) {
      undoEntry.current = null;
      setUndoNotice(null);
      return;
    }
    recordRevivedIds(revived);
    undoEntry.current = null;
    setUndoNotice(null);
    if (undoTimeout.current) window.clearTimeout(undoTimeout.current);
    skipNextSave.current = true;
    applyState(restored);
    saveState(restored);
    setPendingSaves((current) => current + 1);
    setSyncMessage("Deleted records restored on this device. Sync to share the restore.");
  }

  useEffect(() => {
    const before = previousSnapshot.current;
    previousSnapshot.current = snapshot;
    if (before) recordDeletedIds(removedIdsSince(before, snapshot));
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    saveState(snapshot);
    if (hydrated.current) {
      setPendingSaves((current) => current + 1);
      setSyncMessage(null);
    }
    hydrated.current = true;
  }, [snapshot]);

  useEffect(() => {
    function updateOnline() {
      setOnline(navigator.onLine);
    }
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  /**
   * Live permission binding: another tab (for example the owner's) writes the
   * staff record, and this tab reloads it immediately instead of trusting a
   * stale login snapshot.
   */
  useEffect(() => {
    function syncFromStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      skipNextSave.current = true;
      applyState(loadState());
    }
    window.addEventListener("storage", syncFromStorage);
    return () => window.removeEventListener("storage", syncFromStorage);
  }, []);

  /**
   * Offline-first sync: push this device's records, merge them with the team's
   * copy, and replace the local document with the combined result.
   */
  async function handleSync() {
    if (syncBusy) return;
    setSyncBusy(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const result = await pushAndPull(snapshot);
      skipNextSave.current = true;
      applyState(result.state);
      saveState(result.state);
      setPendingSaves(0);
      setSyncSettings(loadSyncSettings());
      setSyncMessage("Synced. Every signed-in device now shares these records.");
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Sync failed.");
    } finally {
      setSyncBusy(false);
    }
  }

  /**
   * Opening the app pulls the team's shared document once, so staff and farms
   * that never press Sync still receive Pro, the marketplace listings and the
   * custom targets. Local edits are never overwritten: it waits until nothing
   * on this device is waiting to be synced.
   */
  const autoPulled = useRef(false);
  useEffect(() => {
    if (!session || autoPulled.current || !navigator.onLine || pendingSaves > 0) return;
    autoPulled.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const result = await pullFarmState();
        if (cancelled || !result) return;
        skipNextSave.current = true;
        applyState(result.state);
        saveState(result.state);
        setSyncSettings(loadSyncSettings());
      } catch {
        // Offline or a server without a document yet: keep working locally.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, online, pendingSaves]);

  /** A cached session opens the farm offline; online it is re-checked quietly. */
  useEffect(() => {
    if (!session || !navigator.onLine) return;
    let cancelled = false;
    fetchMe(session.token)
      .then((user) => {
        if (cancelled) return;
        setSession(saveSession({ ...session, user }));
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof AuthError && error.status === 401) {
          clearSession();
          setSession(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session?.token, online]);

  /** Admin keeps the sign-in list current so resets and branch links are visible. */
  useEffect(() => {
    if (!session || session.user.role !== "admin" || !navigator.onLine) return;
    let cancelled = false;
    listAccounts(session.token)
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        setAccountsError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        setAccountsError(
          error instanceof Error ? error.message : "Could not load the app sign-ins.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [session?.token, session?.user.role, online]);

  /** Staff invite codes live on the server so any phone can redeem them. */
  useEffect(() => {
    if (!session || session.user.role !== "admin" || !navigator.onLine) return;
    let cancelled = false;
    listStaffInvites(session.token)
      .then((list) => {
        if (cancelled) return;
        setStaffInvites(list);
        setInvitesError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        setInvitesError(
          error instanceof Error ? error.message : "Could not load the staff join codes.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [session?.token, session?.user.role, online]);

  async function reloadAccounts(token: string) {
    try {
      setAccounts(await listAccounts(token));
      setAccountsError(null);
    } catch (error) {
      setAccountsError(
        error instanceof Error ? error.message : "Could not load the app sign-ins.",
      );
    }
  }

  async function reloadInvites(token: string) {
    try {
      setStaffInvites(await listStaffInvites(token));
      setInvitesError(null);
    } catch (error) {
      setInvitesError(
        error instanceof Error ? error.message : "Could not load the staff join codes.",
      );
    }
  }

  async function handleCreateInvite(input: {
    name: string;
    phone: string;
    role: string;
  }): Promise<string | null> {
    if (!session) return "Sign in again.";
    setInvitesBusy(true);
    try {
      const invite = await createStaffInvite(session.token, input);
      setStaffInvites((current) => [invite, ...current.filter((item) => item.code !== invite.code)]);
      setInvitesError(null);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not create the join code.";
    } finally {
      setInvitesBusy(false);
    }
  }

  async function handleCreateAccount(input: {
    staffId?: string;
    name: string;
    username: string;
    password: string;
    farm?: FarmAccess;
  }): Promise<string | null> {
    if (!session) return "Sign in again.";
    try {
      await createStaffSignIn(session.token, {
        ...input,
        staffId: input.staffId ?? "",
        // Hydroponic staff keep their own farm unless a farm is chosen explicitly.
        farm: input.farm ?? (input.staffId ? "hydroponics" : "all"),
        role: "staff",
      });
      await reloadAccounts(session.token);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not create the sign-in.";
    }
  }

  async function handleResetAccountPassword(
    username: string,
    password: string,
  ): Promise<string | null> {
    if (!session) return "Sign in again.";
    try {
      await resetAccountPassword(session.token, username, password);
      await reloadAccounts(session.token);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not reset the password.";
    }
  }

  async function handleRemoveAccount(username: string): Promise<string | null> {
    if (!session) return "Sign in again.";
    try {
      await removeAccount(session.token, username);
      await reloadAccounts(session.token);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not remove the sign-in.";
    }
  }

  function handleSignedIn(next: AuthSession) {
    saveSession(next);
    setSession(next);
    setNavOpen(false);
    // Every sign-in starts at the farm picker.
    setModule(null);
    setPoultryTab("daily");
  }

  /** Keeps the cached session in step after a Google link change. */
  function handleUserChanged(user: AuthUser) {
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, user };
      saveSession(next);
      return next;
    });
  }

  async function handleLinkGoogle(credential: string): Promise<string | null> {
    if (!session) return "Sign in again.";
    try {
      handleUserChanged(await linkGoogleAccount(session.token, credential));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not link Google.";
    }
  }

  async function handleUnlinkGoogle(): Promise<string | null> {
    if (!session) return "Sign in again.";
    try {
      handleUserChanged(await unlinkGoogleAccount(session.token));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not remove Google Sign-In.";
    }
  }

  async function handleSignOut() {
    if (session) await signOut(session.token);
    else clearSession();
    setSession(null);
    setNavOpen(false);
    setReportOpen(false);
    setModule(null);
    setPoultryTab("daily");
    setPoultryReceiptId(null);
    setPoultryReportOpen(false);
  }

  const activeCrop = findCrop(crops, activeCropId);
  const record = useMemo(
    () => (activeCropId ? records[activeCropId] ?? createRecord() : null),
    [activeCropId, records],
  );
  const branchExpenses = useMemo(
    () =>
      activeBranchId
        ? expenses.filter((expense) => expense.branchId === activeBranchId)
        : expenses,
    [activeBranchId, expenses],
  );
  const branchSales = useMemo(
    () => (activeBranchId ? sales.filter((sale) => sale.branchId === activeBranchId) : sales),
    [activeBranchId, sales],
  );
  const cropSales = useMemo(
    () => (activeCropId ? branchSales.filter((sale) => sale.cropId === activeCropId) : []),
    [activeCropId, branchSales],
  );
  const salesTotals = useMemo(() => salesSummary(branchSales), [branchSales]);
  // The three virtual wallets are company-wide: every branch's completed sales
  // funds them, so switching branches never changes a wallet balance.
  const walletLedger = useMemo(
    () => buildWalletLedger(sales, expenses, payslips, investments, wallets),
    [sales, expenses, payslips, investments, wallets],
  );
  const companySalaryWallet =
    walletLedger.find((wallet) => wallet.id === "salaries") ?? walletLedger[0];
  const companyReserveWallet =
    walletLedger.find((wallet) => wallet.id === "reserve") ?? walletLedger[0];
  const completedSales = useMemo(() => completedSalesTotal(sales), [sales]);
  const creditSales = useMemo(
    () => round2(sales.reduce((sum, sale) => sum + sale.creditAmount, 0)),
    [sales],
  );
  const debtorCount = useMemo(
    () => groupByCustomer(branchSales).filter((customer) => customer.totals.totalCredit > 0.004).length,
    [branchSales],
  );
  // The master exemption is a stored claim, not a live name check: renaming a
  // farm can never unlock Pro, and every teammate on the synced workspace
  // inherits the same Pro state when they join with a code.
  const isMasterFarm = masterFarm;
  const proActive = isProFarm || isMasterFarm;
  /** Open notifications for the current program week, shown on the Targets tab. */
  const targetAlerts = useMemo(() => {
    const startDate = targets.config.startDate;
    const today = programPosition(todayIso(), startDate);
    // Past the last planned year the badge goes quiet instead of replaying year 1.
    const year = targets.config.years.find((item) => item.year === (today?.year ?? 1));
    if (!year) return 0;
    const snapshot = computeSnapshot({
      target: year,
      yearIndex: year.year,
      week: today?.week ?? 1,
      series: buildWeeklySeries(records, sales, expenses, startDate, year.year),
      activeSlots: Object.values(records).reduce(
        (sum, record) => sum + plantsRemaining(record),
        0,
      ),
      completedSales,
      ledger: walletLedger,
    });
    return buildTasks({
      target: year,
      yearIndex: year.year,
      snapshot,
      reserveBalance: walletLedger.find((wallet) => wallet.id === "reserve")?.balance ?? 0,
      doneMilestones: targets.doneMilestones,
    })
      .filter((task) => proActive || task.kind !== "recurring")
      .filter(
        (task) =>
          !targets.doneTasks.includes(task.id) && !targets.dismissed.includes(task.id),
      ).length;
  }, [targets, records, sales, expenses, completedSales, walletLedger, proActive]);
  // Identity comes from the signed-in account, never from a role dropdown.
  const isAdmin = session?.user.role === "admin";
  useEffect(() => {
    if (!isMasterFarm || isProFarm) return;
    setIsProFarm(true);
    setProUnlockedAt((current) => current ?? new Date().toISOString());
  }, [isMasterFarm, isProFarm]);
  const viewerStaff: Staff | null =
    session && session.user.role === "staff"
      ? staff.find((member) => member.id === session.user.staffId) ??
        (session.user.jobTitle
          ? {
              // A worker who joined with a code has no synced staff record yet;
              // their pre-assigned role still decides which tools open.
              id: "",
              name: session.user.name,
              jobTitle: roleJobTitle(session.user.jobTitle),
              monthlySalary: 0,
              salaryStatus: "approved",
              branchId: branches[0]?.id ?? "",
              joinedAt: "",
            }
          : null)
      : null;
  const viewerPermissions = isAdmin
    ? permissionsForStaff(null, ownerRest)
    : viewerStaff
      ? permissionsForStaff(viewerStaff, ownerRest)
      : EMPTY_PERMISSIONS;
  // Reads the newest record on every render, including after another tab saves.
  void liveRevision;
  const branchEntryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const branch of branches) counts[branch.id] = 0;
    for (const entry of [...expenses, ...sales]) {
      if (entry.branchId in counts) counts[entry.branchId] += 1;
    }
    return counts;
  }, [branches, expenses, sales]);
  const receiptSale = receiptSaleId ? sales.find((sale) => sale.id === receiptSaleId) ?? null : null;
  const receiptCrop = receiptSale ? crops.find((crop) => crop.id === receiptSale.cropId) ?? null : null;
  const statementCustomer = useMemo(() => {
    if (!statementKey) return null;
    return groupByCustomer(branchSales).find((customer) => customer.key === statementKey) ?? null;
  }, [statementKey, branchSales]);

  /* Poultry is scoped to the chosen location; older untagged entries belong to
     the first location, so nothing captured before locations existed is lost. */
  const locationOf = (branchId: string) =>
    branchId && poultryLocations.some((location) => location.id === branchId)
      ? branchId
      : (poultryLocations[0]?.id ?? "");
  const atLocation = <T extends { branchId: string }>(items: T[]): T[] =>
    items.filter((item) => locationOf(item.branchId) === poultryLocationId);
  const poultrySalesHere = atLocation(poultrySales);
  const poultryLogsHere = atLocation(poultryLogs);
  const poultryExpensesHere = atLocation(poultryExpenses);
  const poultryCapitalHere = atLocation(poultryCapital);
  const poultryBirdSalesHere = atLocation(poultryBirdSales);
  const poultryBatchesHere = poultryBatches.filter(
    (batch) => locationOf(batch.locationId) === poultryLocationId,
  );
  const poultryReceipt = poultryReceiptId
    ? poultrySales.find((sale) => sale.id === poultryReceiptId) ?? null
    : null;
  const fishReceipt = fishReceiptId
    ? fishSales.find((sale) => sale.id === fishReceiptId) ?? null
    : null;
  // The client receipt covers every purchase the buyer made from that one arm.
  const fishStatementCustomer = fishStatement
    ? groupFishSalesByCustomer(
        fishSales.filter((sale) => sale.division === fishStatement.division),
      ).find((customer) => customer.key === fishStatement.customerKey) ?? null
    : null;

  function toggleCrop(id: string) {
    setActiveCropId((current) => (current === id ? null : id));
  }

  function updateRecord(patch: Partial<CropRecord>) {
    if (!activeCropId) return;
    setRecords((current) => ({
      ...current,
      [activeCropId]: { ...(current[activeCropId] ?? createRecord()), ...patch },
    }));
  }

  function addPlantingEntry(entry: Omit<PlantingEntry, "id" | "loggedAt">) {
    if (!activeCropId) return;
    setRecords((current) => {
      const existing = current[activeCropId] ?? createRecord();
      return {
        ...current,
        [activeCropId]: {
          ...existing,
          plantingEntries: [...existing.plantingEntries, newPlantingEntry(entry)],
        },
      };
    });
  }

  function updatePlantingEntry(entryId: string, input: Omit<PlantingEntry, "id" | "loggedAt">) {
    if (!activeCropId) return;
    setRecords((current) => {
      const existing = current[activeCropId] ?? createRecord();
      return {
        ...current,
        [activeCropId]: {
          ...existing,
          plantingEntries: existing.plantingEntries.map((entry) =>
            entry.id === entryId ? { ...entry, ...input } : entry,
          ),
        },
      };
    });
  }

  function removePlantingEntry(entryId: string) {
    if (!activeCropId) return;
    captureUndo("Planting entry removed");
    setRecords((current) => {
      const existing = current[activeCropId] ?? createRecord();
      return {
        ...current,
        [activeCropId]: {
          ...existing,
          plantingEntries: existing.plantingEntries.filter((entry) => entry.id !== entryId),
        },
      };
    });
  }

  function addCrop(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = uniqueCropId(trimmed, crops);
    setCrops((current) => [...current, { id, name: trimmed, emoji: NEW_CROP_EMOJI }]);
    setActiveCropId(id);
  }

  function addBranch(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const base = slugifyCropName(trimmed) || "branch";
    const taken = new Set(branches.map((branch) => branch.id));
    let id = base;
    let suffix = 2;
    while (taken.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    setBranches((current) => [...current, { id, name: trimmed }]);
    setActiveBranchId(id);
  }

  function removeBranch(id: string) {
    if (branches.length <= 1) return;
    const fallback = branches.find((branch) => branch.id !== id);
    if (!fallback) return;
    captureUndo("Branch removed");
    setBranches((current) => current.filter((branch) => branch.id !== id));
    setExpenses((current) =>
      current.map((expense) =>
        expense.branchId === id ? { ...expense, branchId: fallback.id } : expense,
      ),
    );
    setSales((current) =>
      current.map((sale) => (sale.branchId === id ? { ...sale, branchId: fallback.id } : sale)),
    );
    setActiveBranchId((current) => (current === id ? null : current));
  }

  function removeCrop(id: string) {
    const crop = crops.find((item) => item.id === id);
    if (!crop) return;
    if (crops.length <= 1) {
      window.alert("Keep at least one crop. Add another crop first, then remove this one.");
      return;
    }
    const cropRecord = records[id];
    const entryCount =
      (cropRecord?.plantingEntries.length ?? 0) + (cropRecord?.lossEntries.length ?? 0);
    const saleCount = sales.filter((sale) => sale.cropId === id).length;
    if (
      !window.confirm(
        `Remove ${crop.name}? This also removes ${entryCount} production record${entryCount === 1 ? "" : "s"} and ${saleCount} sale${saleCount === 1 ? "" : "s"}. You can undo it straight afterwards.`,
      )
    ) {
      return;
    }
    captureUndo(`${crop.name} crop removed`);
    setCrops((current) => current.filter((crop) => crop.id !== id));
    setRecords((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setSales((current) => current.filter((sale) => sale.cropId !== id));
    setActiveCropId((current) => (current === id ? null : current));
  }

  function addPlastic(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const base = slugifyCropName(trimmed);
    const taken = new Set(plastics.map((plastic) => plastic.id));
    let id = base;
    let suffix = 2;
    while (taken.has(id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    setPlastics((current) => [...current, { id, name: trimmed }]);
  }

  function removePlastic(id: string) {
    if (plastics.length <= 1) return;
    captureUndo("Plastic type removed");
    setPlastics((current) => current.filter((plastic) => plastic.id !== id));
    setCollections((current) => current.filter((entry) => entry.plasticId !== id));
    setDiscards((current) => current.filter((entry) => entry.plasticId !== id));
  }

  function logCollection(plasticId: string, quantity: number, costPerBox: number) {
    setCollections((current) => [
      ...current,
      newCollectionEntry(plasticId, quantity, costPerBox),
    ]);
  }

  function removeCollection(id: string) {
    captureUndo("Box collection removed");
    setCollections((current) => current.filter((entry) => entry.id !== id));
  }

  function logDiscard(input: DiscardInput) {
    setDiscards((current) => [...current, newDiscardEntry(input)]);
  }

  function removeDiscard(id: string) {
    captureUndo("Discard entry removed");
    setDiscards((current) => current.filter((entry) => entry.id !== id));
  }

  function addLossEntry(input: LossInput) {
    if (!activeCropId) return;
    setRecords((current) => {
      const existing = current[activeCropId] ?? createRecord();
      return {
        ...current,
        [activeCropId]: {
          ...existing,
          lossEntries: [...existing.lossEntries, newLossEntry(input)],
        },
      };
    });
  }

  function removeLossEntry(lossId: string) {
    if (!activeCropId) return;
    captureUndo("Plant loss entry removed");
    setRecords((current) => {
      const existing = current[activeCropId] ?? createRecord();
      return {
        ...current,
        [activeCropId]: {
          ...existing,
          lossEntries: existing.lossEntries.filter((entry) => entry.id !== lossId),
        },
      };
    });
  }

  function addSale(input: SaleInput): Sale {
    const sale = newSale(input, nextReceiptNumber);
    setSales((current) => [...current, sale]);
    setNextReceiptNumber((current) => current + 1);
    return sale;
  }

  function updateSale(id: string, input: SaleInput) {
    setSales((current) =>
      current.map((sale) => (sale.id === id ? withSaleInput(sale, input) : sale)),
    );
  }

  function addExpense(input: ExpenseInput) {
    // Staff submissions up to GH₵ 50 are auto-approved; larger ones wait for the
    // owner and stay out of every wallet until they are reviewed.
    const submittedBy = viewerStaff?.name;
    const needsReview = Boolean(viewerStaff) && input.amount > 50;
    setExpenses((current) => [
      ...current,
      newExpense({
        ...input,
        approval: needsReview ? "pending" : "approved",
        submittedBy,
      }),
    ]);
  }

  function updateExpense(id: string, input: ExpenseInput) {
    setExpenses((current) =>
      current.map((expense) => (expense.id === id ? { ...expense, ...input } : expense)),
    );
  }

  function removeExpense(id: string) {
    captureUndo("Expense removed");
    setExpenses((current) => current.filter((expense) => expense.id !== id));
  }

  function addExpenseCategory(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setExpenseCategories((current) =>
      current.some((category) => category.toLowerCase() === trimmed.toLowerCase())
        ? current
        : [...current, trimmed],
    );
  }

  function saveWalletConfig(config: WalletConfig) {
    setWallets(config);
  }

  function toggleTargetTask(id: string) {
    setTargets((current) => {
      const done = current.doneTasks.includes(id);
      return {
        ...current,
        doneTasks: done
          ? current.doneTasks.filter((taskId) => taskId !== id)
          : [...current.doneTasks, id],
        dismissed: done ? current.dismissed : current.dismissed.filter((taskId) => taskId !== id),
      };
    });
  }

  function dismissTargetAlerts(ids: string[]) {
    setTargets((current) => ({
      ...current,
      dismissed: [...new Set([...current.dismissed, ...ids])],
    }));
  }

  function toggleTargetMilestone(id: string) {
    setTargets((current) => ({
      ...current,
      doneMilestones: current.doneMilestones.includes(id)
        ? current.doneMilestones.filter((milestoneId) => milestoneId !== id)
        : [...current.doneMilestones, id],
    }));
  }

  function saveTargetConfig(config: FarmTargets) {
    setTargets({ config, doneTasks: [], doneMilestones: [], dismissed: [], teamCheckIns: [] });
  }

  function resetTargets() {
    setTargets(defaultTargetsState());
  }

  /** New pay figures start pending until admin approves them. */
  function addStaff(input: StaffFormInput) {
    const member: Staff = {
      name: input.name,
      jobTitle: input.jobTitle,
      monthlySalary: input.monthlySalary,
      branchId: input.branchId,
      permissions: input.permissions ?? defaultPermissionsForTitle(input.jobTitle),
      salaryStatus: "pending",
      id: nextStaffId(staff),
      joinedAt: new Date().toISOString(),
    };
    setStaff((current) => [...current, member]);
  }

  /**
   * Saving a promotion updates the live staff record: the title preset is applied,
   * non-conflicting tools are kept, and an immutable history entry is written only
   * when the title, salary or ⭐ partner status actually changed.
   */
  function updateStaff(id: string, input: StaffFormInput) {
    setStaff((current) =>
      current.map((member) => {
        if (member.id !== id) return member;
        const titleChanged = member.jobTitle !== input.jobTitle;
        const previousPermissions =
          member.permissions ?? defaultPermissionsForTitle(member.jobTitle);
        const permissions: FeaturePermissions = titleChanged
          ? input.permissions ??
            cumulativePermissions(member.jobTitle, input.jobTitle, previousPermissions)
          : input.permissions ?? previousPermissions;
        const salaryChanged = Math.abs(member.monthlySalary - input.monthlySalary) > 0.004;
        const next: Staff = {
          ...member,
          name: input.name,
          jobTitle: input.jobTitle,
          monthlySalary: input.monthlySalary,
          branchId: input.branchId,
          permissions,
          // Only a changed pay figure goes back through approval.
          salaryStatus: salaryChanged ? "pending" : member.salaryStatus,
        };
        if (!promotionNeeded(member, next)) return next;
        const entry = makePromotionEntry(member, next, {
          effectiveDate: input.effectiveDate || todayIso(),
          note: input.promotionNote,
          updatedBy: "Founder/Owner",
        });
        return {
          ...next,
          promotionHistory: [...(member.promotionHistory ?? []), entry],
        };
      }),
    );
  }

  /** Bulk approval after admin has reviewed the edited figures. */
  function approveAllStaff() {
    setStaff((current) =>
      current.map((member) =>
        member.monthlySalary > 0 ? { ...member, salaryStatus: "approved" } : member,
      ),
    );
  }

  function approveStaff(id: string) {
    setStaff((current) =>
      current.map((member) =>
        member.id === id && member.monthlySalary > 0
          ? { ...member, salaryStatus: "approved" }
          : member,
      ),
    );
  }

  function removeStaff(id: string) {
    captureUndo("Staff record removed (their sign-in stays removed)");
    setStaff((current) => current.filter((member) => member.id !== id));
    // Removing the staff record also ends that person's app sign-in.
    const linked = accounts.find((account) => account.staffId === id);
    if (linked && session) {
      void removeAccount(session.token, linked.username)
        .then(() => reloadAccounts(session.token))
        .catch(() => undefined);
    }
  }

  /** Release the month's agreed salaries, pro-rated when the wallet cannot cover them. */
  function paySalaries(month: string) {
    const available = Math.max(0, companySalaryWallet.balance);
    if (available <= 0) return;
    const due = staff.filter(
      (member) =>
        onCompanyPayroll(member) &&
        salaryApproved(member) &&
        !alreadyPaid(payslips, member.id, month),
    );
    // A promotion applies the new figure from its effective month forward only.
    const committed = round2(
      due.reduce((sum, member) => sum + salaryForMonth(member, month), 0),
    );
    const created: Payslip[] = due
      .map((member) => {
        const memberSalary = salaryForMonth(member, month);
        const amount = salaryPayable(memberSalary, committed, available);
        return {
          id: newId("payslip"),
          staffId: member.id,
          staffName: member.name,
          jobTitle: titleForMonth(member, month),
          month,
          kind: "salary" as const,
          label: `Salary — ${formatMonth(month)}`,
          percent: percentOf(amount, available),
          monthlySalary: memberSalary,
          walletAvailable: available,
          amount,
          branchId: member.branchId,
          paidAt: new Date().toISOString(),
        };
      })
      .filter((payslip) => payslip.amount > 0);
    if (created.length === 0) return;
    setPayslips((current) => [...current, ...created]);
  }

  function addBonus(input: Omit<AnnualBonus, "id" | "paidPayslipId">) {
    setBonuses((current) => [...current, newAnnualBonus(input)]);
  }

  /** Bonuses are paid as a percentage of the reserve wallet. */
  function payBonus(bonusId: string) {
    const bonus = bonuses.find((item) => item.id === bonusId);
    if (!bonus || bonus.paidPayslipId) return;
    const member = staff.find((person) => person.id === bonus.staffId);
    if (!member) return;
    const available = Math.max(0, companyReserveWallet.balance);
    const amount = payrollAmount(bonus.percent, available);
    if (amount <= 0) {
      window.alert(
        "The reserve wallet is empty. Completed sales must fund it before a bonus can be paid.",
      );
      return;
    }
    const payslip: Payslip = {
      id: newId("payslip"),
      staffId: member.id,
      staffName: member.name,
      jobTitle: member.jobTitle,
      month: monthKey(),
      kind: "bonus",
      label: bonus.label,
      percent: bonus.percent,
      monthlySalary: 0,
      walletAvailable: available,
      amount,
      branchId: member.branchId,
      paidAt: new Date().toISOString(),
    };
    setPayslips((current) => [...current, payslip]);
    setBonuses((current) =>
      current.map((item) =>
        item.id === bonusId ? { ...item, paidPayslipId: payslip.id } : item,
      ),
    );
  }

  function removeBonus(id: string) {
    if (!window.confirm("Remove this annual bonus? A paid bonus keeps its payslip.")) return;
    captureUndo("Annual bonus removed");
    setBonuses((current) => current.filter((bonus) => bonus.id !== id));
  }

  const specialPartners = staff.filter((member) => member.specialPartner);

  function updateAsset(id: string, update: (asset: RevenueAsset) => RevenueAsset) {
    setAssets((current) => current.map((asset) => (asset.id === id ? update(asset) : asset)));
  }

  /** Purchase activation plus the figures captured when the asset is set up. */
  function setupAsset(
    id: string,
    patch: {
      purchased: boolean;
      purchaseDate: string;
      defaultDailyTarget: number;
      initialCredit: number;
    },
  ) {
    updateAsset(id, (asset) => ({ ...asset, ...patch }));
  }

  function logAssetSale(
    id: string,
    input: { date: string; driverName: string; target: number; actual: number; notes: string },
  ) {
    updateAsset(id, (asset) => ({
      ...asset,
      // The first logged target becomes the pre-filled default for future days.
      defaultDailyTarget: asset.defaultDailyTarget > 0 ? asset.defaultDailyTarget : input.target,
      salesEntries: [...asset.salesEntries, newAssetSalesEntry(input)],
    }));
  }

  function removeAssetSale(id: string, entryId: string) {
    captureUndo("Asset remittance removed");
    updateAsset(id, (asset) => ({
      ...asset,
      salesEntries: asset.salesEntries.filter((entry) => entry.id !== entryId),
    }));
  }

  function repayAssetCredit(id: string, amount: number, date: string, note: string) {
    const asset = assets.find((item) => item.id === id);
    if (!asset) return;
    const ledger = assetLedger(asset, expenses);
    const applied = round2(
      Math.min(Math.max(0, amount), ledger.creditPool, ledger.creditRemaining),
    );
    if (applied <= 0) return;
    updateAsset(id, (current) => ({
      ...current,
      creditRepayments: [
        ...current.creditRepayments,
        { id: newId("asset-repayment"), amount: applied, date, note },
      ],
    }));
  }

  /**
   * Asset upkeep is ring-fenced: it must fit the 10% maintenance reserve, and any
   * emergency excess can only be covered by an admin-approved owner loan.
   */
  function addAssetMaintenance(
    id: string,
    input: {
      amount: number;
      date: string;
      note: string;
      item: string;
      loanTopUp: boolean;
    },
  ) {
    const asset = assets.find((item) => item.id === id);
    if (!asset) return;
    const ledger = assetLedger(asset, expenses);
    const amount = round2(input.amount);
    const shortfall = round2(Math.max(0, amount - Math.max(0, ledger.maintenanceReserve)));
    if (amount <= 0) return;
    if (shortfall > 0 && !input.loanTopUp) {
      window.alert(
        `Only ${formatCurrency(Math.max(0, ledger.maintenanceReserve))} is available in the 10% maintenance reserve. Reduce the expense or use the owner out-of-pocket loan top-up.`,
      );
      return;
    }
    if (shortfall > 0) {
      updateAsset(id, (current) => ({
        ...current,
        loanTopUps: [
          ...current.loanTopUps,
          {
            id: newId("asset-topup"),
            amount: shortfall,
            date: input.date,
            note: `Owner loan for ${input.item}`,
          },
        ],
      }));
    }
    setExpenses((current) => [
      ...current,
      newExpense({
        category: ASSET_CATEGORY,
        item: input.item || "Asset upkeep",
        amount,
        datePurchased: input.date,
        notes: [input.note, shortfall > 0 ? "Owner out-of-pocket loan covered the shortfall" : ""]
          .filter(Boolean)
          .join(" · "),
        branchId: activeBranchId ?? branches[0]?.id ?? "",
        walletId: "reserve",
        nutrient: false,
        assetId: id,
        assetKind: "maintenance",
      }),
    ]);
  }

  function payAssetShare(id: string, role: AssetPayoutRole, amount: number, note: string) {
    if (amount <= 0) return;
    updateAsset(id, (asset) => ({
      ...asset,
      payouts: [
        ...asset.payouts,
        { id: newId("asset-payout"), role, amount: round2(amount), date: todayIso(), note },
      ],
    }));
  }

  /** Team task locking: one completion plus co-work presence, guarded for 30 minutes. */
  function checkInTargetTask(taskId: string, kind: TeamCheckInKind): string | null {
    if (!viewerStaff) return "Choose the staff member first.";
    const permissions = permissionsForStaff(viewerStaff, ownerRest);
    if (!permissions.teamTasks) return "This role does not include team task check-in.";
    const guard = checkInGuardMessage(
      targets.teamCheckIns,
      taskId,
      viewerStaff.id,
      new Date(),
    );
    if (guard) return guard;
    const position = programPosition(accraTodayIso(), targets.config.startDate);
    const weekKey = position ? `${position.year}-W${String(position.week).padStart(2, "0")}` : "";
    const checkIn = {
      id: newId("check-in"),
      taskId,
      weekKey,
      staffId: viewerStaff.id,
      staffName: viewerStaff.name,
      kind,
      at: new Date().toISOString(),
    };
    setTargets((current) => ({
      ...current,
      teamCheckIns: [...current.teamCheckIns, checkIn],
      doneTasks:
        kind === "completed"
          ? [...new Set([...current.doneTasks, taskId])]
          : current.doneTasks,
    }));
    return null;
  }

  function addOpsLog(input: Omit<OpsLogEntry, "id" | "loggedAt">) {
    setOpsLogs((current) => [...current, newOpsLogEntry(input)]);
  }

  function removeOpsLog(id: string) {
    captureUndo("Operations log removed");
    setOpsLogs((current) => current.filter((entry) => entry.id !== id));
  }

  function addOrder(input: Omit<CustomerOrder, "id" | "loggedAt">) {
    setOrders((current) => [...current, newCustomerOrder(input)]);
  }

  function removeOrder(id: string) {
    captureUndo("Customer order removed");
    setOrders((current) => current.filter((order) => order.id !== id));
  }

  function approveExpense(id: string) {
    setExpenses((current) =>
      current.map((expense) =>
        expense.id === id ? { ...expense, approval: "approved", submittedBy: expense.submittedBy } : expense,
      ),
    );
  }

  /** Only admin can mark ⭐ Special Business Partners, and never more than two. */
  function toggleSpecialPartner(id: string) {
    const member = staff.find((person) => person.id === id);
    if (!member) return;
    const partners = staff.filter((person) => person.specialPartner);
    if (!member.specialPartner && partners.length >= MAX_SPECIAL_PARTNERS) {
      window.alert(
        `Only ${MAX_SPECIAL_PARTNERS} Special Business Partners can be assigned. Remove the badge from someone else first.`,
      );
      return;
    }
    setStaff((current) =>
      current.map((person) => {
        if (person.id !== id) return person;
        const next: Staff = { ...person, specialPartner: !person.specialPartner };
        const entry = makePromotionEntry(person, next, {
          effectiveDate: todayIso(),
          note: next.specialPartner
            ? "⭐ Special Business Partner badge assigned"
            : "⭐ Special Business Partner badge removed",
          updatedBy: "Founder/Owner",
        });
        return {
          ...next,
          promotionHistory: [...(person.promotionHistory ?? []), entry],
        };
      }),
    );
  }

  function addInvestment(input: InvestmentInput) {
    setInvestments((current) => [...current, newInvestment(input)]);
  }

  function repayInvestment(investmentId: string, amount: number, date: string, note: string) {
    setInvestments((current) =>
      current.map((investment) =>
        investment.id === investmentId
          ? {
              ...investment,
              repayments: [
                ...investment.repayments,
                { id: newId("repayment"), amount: round2(amount), date, note },
              ],
            }
          : investment,
      ),
    );
  }

  function removeInvestment(id: string) {
    captureUndo("Investment removed");
    setInvestments((current) => current.filter((investment) => investment.id !== id));
  }

  function openStatement(customerKey: string, mode: StatementMode) {
    setStatementMode(mode);
    setStatementKey(customerKey);
  }

  function loadSampleData() {
    if (
      !window.confirm(
        "Replace everything in this browser with the sample Lettuce & Kale farm? Your current entries will be cleared.",
      )
    ) {
      return;
    }
    const sample = createSampleState();
    setCrops(sample.crops);
    setActiveCropId(sample.activeCropId);
    setBranches(sample.branches);
    setActiveBranchId(sample.activeBranchId);
    setRecords(sample.records);
    setPlastics(sample.plastics);
    setCollections(sample.collections);
    setDiscards(sample.discards);
    setSales(sample.sales);
    setExpenses(sample.expenses);
    setExpenseCategories(sample.expenseCategories);
    setWallets(sample.wallets);
    setStaff(sample.staff);
    setPayslips(sample.payslips);
    setBonuses(sample.bonuses);
    setInvestments(sample.investments);
    setFarm(sample.farm);
    setNextReceiptNumber(sample.nextReceiptNumber);
    setReceiptSaleId(null);
    setStatementKey(null);
  }

  function removeSale(id: string) {
    captureUndo("Sale removed");
    setSales((current) => current.filter((sale) => sale.id !== id));
    setReceiptSaleId((current) => (current === id ? null : current));
  }

  const activePoultryLocation =
    poultryLocations.find((location) => location.id === activePoultryLocationId) ??
    poultryLocations[0] ??
    null;
  const poultryLocationId = activePoultryLocation?.id ?? "";

  function addPoultrySale(input: PoultrySaleInput) {
    const sale = newPoultrySale({ ...input, branchId: poultryLocationId }, nextReceiptNumber);
    setPoultrySales((current) => [...current, sale]);
    setNextReceiptNumber((current) => current + 1);
    return sale;
  }

  function removePoultrySale(id: string) {
    captureUndo("Poultry sale removed");
    setPoultrySales((current) => current.filter((sale) => sale.id !== id));
  }

  function addPoultryLog(input: PoultryLogInput) {
    setPoultryLogs((current) => [
      ...current,
      newPoultryLog({ ...input, branchId: poultryLocationId }),
    ]);
  }

  function removePoultryLog(id: string) {
    captureUndo("Poultry entry removed");
    setPoultryLogs((current) => current.filter((entry) => entry.id !== id));
  }

  function addPoultryExpense(input: PoultryExpenseInput) {
    setPoultryExpenses((current) => [
      ...current,
      newPoultryExpense({ ...input, branchId: poultryLocationId }),
    ]);
  }

  function removePoultryExpense(id: string) {
    captureUndo("Poultry expense removed");
    setPoultryExpenses((current) => current.filter((expense) => expense.id !== id));
  }

  function addPoultryBirdSale(input: PoultryBirdSaleInput) {
    const sale = newPoultryBirdSale({ ...input, branchId: poultryLocationId }, nextReceiptNumber);
    setPoultryBirdSales((current) => [...current, sale]);
    setNextReceiptNumber((current) => current + 1);
    return sale;
  }

  function removePoultryBirdSale(id: string) {
    captureUndo("Bird sale removed");
    setPoultryBirdSales((current) => current.filter((sale) => sale.id !== id));
  }

  function savePoultryFlock(flock: PoultryFlock) {
    setPoultryFlock(flock);
  }

  function addPoultryBatch(name: string, input: Partial<PoultryFlock> = {}) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPoultryBatches((current) =>
      current.some(
        (batch) =>
          batch.locationId === poultryLocationId &&
          batch.name.toLowerCase() === trimmed.toLowerCase(),
      )
        ? current
        : [...current, newPoultryBatch(trimmed, input, poultryLocationId)],
    );
  }

  function savePoultryBatch(batch: PoultryBatch) {
    setPoultryBatches((current) =>
      current.map((item) => (item.id === batch.id ? { ...batch, locationId: item.locationId } : item)),
    );
  }

  function addPoultryLocation(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPoultryLocations((current) =>
      current.some((item) => item.name.toLowerCase() === trimmed.toLowerCase())
        ? current
        : [...current, { id: newId("poultry-location"), name: trimmed }],
    );
  }

  function removePoultryLocation(id: string) {
    if (poultryLocations.length <= 1) return;
    const fallback = poultryLocations.find((location) => location.id !== id);
    if (!fallback) return;
    setPoultryLocations((current) => current.filter((location) => location.id !== id));
    const adopt = <T extends { branchId: string }>(items: T[]): T[] =>
      items.map((item) => (item.branchId === id ? { ...item, branchId: fallback.id } : item));
    setPoultrySales(adopt);
    setPoultryLogs(adopt);
    setPoultryExpenses(adopt);
    setPoultryCapital(adopt);
    setPoultryBirdSales(adopt);
    setPoultryBatches((current) =>
      current.map((batch) =>
        batch.locationId === id ? { ...batch, locationId: fallback.id } : batch,
      ),
    );
    setActivePoultryLocationId(fallback.id);
  }

  function addFishType(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setFishTypes((current) =>
      current.some((type) => type.toLowerCase() === trimmed.toLowerCase())
        ? current
        : [...current, trimmed],
    );
  }

  function addFishHatcheryBatch(input: FishHatcheryBatchInput) {
    setFishHatcheryBatches((current) => [...current, newFishHatcheryBatch(input)]);
  }

  function removeFishHatcheryBatch(id: string) {
    captureUndo("Fish hatchery batch removed");
    setFishHatcheryBatches((current) => current.filter((batch) => batch.id !== id));
  }

  function addFishGrowoutBatch(input: FishGrowoutBatchInput) {
    setFishGrowoutBatches((current) => [...current, newFishGrowoutBatch(input)]);
  }

  function removeFishGrowoutBatch(id: string) {
    captureUndo("Fish grow-out batch removed");
    setFishGrowoutBatches((current) => current.filter((batch) => batch.id !== id));
  }

  function addFishSale(input: FishSaleInput) {
    const sale = newFishSale(input, nextReceiptNumber);
    setFishSales((current) => [...current, sale]);
    setNextReceiptNumber((current) => current + 1);
    return sale;
  }

  function removeFishSale(id: string) {
    captureUndo("Fish sale removed");
    setFishSales((current) => current.filter((sale) => sale.id !== id));
    setFishReceiptId((current) => (current === id ? null : current));
  }

  function receiveFishPayment(id: string, amount: number) {
    setFishSales((current) =>
      current.map((sale) => (sale.id === id ? withFishSalePayment(sale, amount) : sale)),
    );
  }

  function addFishExpense(input: FishExpenseInput) {
    setFishExpenses((current) => [...current, newFishExpense(input)]);
  }

  function removeFishExpense(id: string) {
    captureUndo("Fish expense removed");
    setFishExpenses((current) => current.filter((expense) => expense.id !== id));
  }

  function togglePoultryTask(checkKey: string) {
    setPoultryTaskChecks((current) =>
      current.includes(checkKey)
        ? current.filter((entry) => entry !== checkKey)
        : [...current, checkKey],
    );
  }

  function addPoultryCapital(input: PoultryCapitalInput) {
    setPoultryCapital((current) => [
      ...current,
      newPoultryCapital({ ...input, branchId: poultryLocationId }),
    ]);
  }

  function removePoultryCapital(id: string) {
    captureUndo("Poultry loan removed");
    setPoultryCapital((current) => current.filter((entry) => entry.id !== id));
    // Repayments of a deleted loan would otherwise linger in the expense ledger.
    setPoultryExpenses((current) =>
      current.map((expense) =>
        expense.capitalId === id ? { ...expense, capitalId: undefined } : expense,
      ),
    );
  }

  function addPoultryExpenseItem(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPoultryExpenseItems((current) =>
      current.some((item) => item.toLowerCase() === trimmed.toLowerCase())
        ? current
        : [...current, trimmed],
    );
  }

  function updateFarm(patch: Partial<FarmProfile>) {
    setFarm((current) => ({ ...current, ...patch }));
  }

  /* Pro, targets and marketplace ------------------------------------------ */

  function markProUnlocked() {
    setIsProFarm(true);
    setProUnlockedAt((current) => current ?? new Date().toISOString());
  }

  function unlockWithMasterPin(pin: string): string | null {
    if (!canUnlockWithMasterPin(pin)) return "That Master PIN is not correct.";
    markProUnlocked();
    // The PIN proves the owner is setting up the master workspace, so this
    // install also manages the public marketplace listings.
    setMasterFarm(true);
    return null;
  }

  async function handlePurchasePro(): Promise<string | null> {
    const result = await purchaseProTemplates();
    if (result.status !== "purchased") return result.message;
    markProUnlocked();
    const request = proRequest;
    setProRequest(null);
    request?.run();
    return null;
  }

  async function handleRestorePro(): Promise<string | null> {
    const result = await restoreProPurchase();
    if (result.status !== "purchased") return result.message;
    markProUnlocked();
    const request = proRequest;
    setProRequest(null);
    request?.run();
    return null;
  }

  /** Runs a Pro action immediately for Pro workspaces, or opens the paywall. */
  function requestPro(reason: string, run: () => void) {
    if (proActive) {
      run();
      return;
    }
    setProRequest({ reason, run, mode: "pro" });
  }

  /**
   * Reports stay free: they ask for one rewarded video before the download and
   * never for a purchase. Pro workspaces download straight away.
   */
  function requestRewarded(reason: string, run: () => void) {
    if (proActive) {
      run();
      return;
    }
    setProRequest({ reason, run, mode: "ad" });
  }

  function handleRewardedUnlock() {
    const request = proRequest;
    setProRequest(null);
    request?.run();
  }

  function addCustomTask(input: Omit<FarmTask, "id" | "createdAt" | "active">) {
    setCustomTasks((current) => [
      ...current,
      {
        ...input,
        id: newId("task"),
        active: true,
        createdAt: new Date().toISOString(),
      },
    ]);
  }

  function updateCustomTask(id: string, patch: Partial<FarmTask>) {
    const updatedAt = new Date().toISOString();
    setCustomTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, ...patch, updatedAt } : task)),
    );
  }

  function removeCustomTask(id: string) {
    setCustomTasks((current) => current.filter((task) => task.id !== id));
  }

  function importProTemplate(templateId: string) {
    const template = PRO_TEMPLATES.find((entry) => entry.id === templateId);
    if (!template) return;
    const fresh = template.tasks.map((seed) => createTaskFromTemplate(template, seed));
    setCustomTasks((current) => [...current, ...fresh]);
  }

  function addMarketListing(listing: MarketListing) {
    setMarketListings((current) => [listing, ...current]);
  }

  function updateMarketListing(id: string, patch: Partial<MarketListing>) {
    const updatedAt = new Date().toISOString();
    setMarketListings((current) =>
      current.map((listing) =>
        listing.id === id ? { ...listing, ...patch, updatedAt } : listing,
      ),
    );
  }

  function removeMarketListing(id: string) {
    setMarketListings((current) => current.filter((listing) => listing.id !== id));
  }

  function refreshPickups() {
    if (!session) return;
    fetchBoxPickups(session.token)
      .then((list) => {
        setPickups(list);
        setPickupError(null);
      })
      .catch((error) =>
        setPickupError(
          error instanceof Error ? error.message : "Could not load box pickups.",
        ),
      );
  }

  useEffect(() => {
    if (!session) return;
    refreshPickups();
    const timer = window.setInterval(refreshPickups, 30000);
    return () => window.clearInterval(timer);
  }, [session?.token]);

  async function markPickupCollected(pickup: BoxPickup) {
    if (!session) return;
    setPickupBusyId(pickup.id);
    try {
      const done = await completeBoxPickup(session.token, pickup.id);
      setPickups((current) => current.map((entry) => (entry.id === done.id ? done : entry)));
      setPickupError(null);
      const plasticId = plastics[0]?.id;
      if (plasticId) {
        setCollections((current) => [
          ...current,
          newCollectionEntry(plasticId, pickup.quantity, 0),
        ]);
        setPendingSaves((current) => current + 1);
        setSyncMessage(
          `${pickup.quantity} ${pickup.quantity === 1 ? "box" : "boxes"} from ${pickup.facilityName} added to box inventory.`,
        );
      }
    } catch (error) {
      setPickupError(
        error instanceof Error ? error.message : "Could not mark this pick-up collected.",
      );
    } finally {
      setPickupBusyId(null);
    }
  }

  if (!session) {
    return <LoginScreen onSignedIn={handleSignedIn} />;
  }

  if (session.user.needsFarmSetup) {
    return (
      <FarmSetupScreen
        session={session}
        farm={farm}
        onSaveFarm={updateFarm}
        onDone={(next) => {
          saveSession(next);
          setSession(next);
        }}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  if (session.user.mustChangePassword) {
    return (
      <PasswordChangeScreen
        session={session}
        onChanged={(next) => {
          saveSession(next);
          setSession(next);
        }}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const accessFarm = session.user.farm ?? "all";
  // Team access is granted farm by farm: the hatchery and grow-out records each
  // have their own switch, and so does the sales and credit section for each arm.
  // A fish-only sign-in always opens both arms; an all-farms sign-in only sees
  // the fish farm when their role includes a fish tool.
  const fishSalesDivisions: ("hatchery" | "grow-out")[] = [];
  if (isAdmin || viewerPermissions.fishHatcherySales) fishSalesDivisions.push("hatchery");
  if (isAdmin || viewerPermissions.fishGrowoutSales) fishSalesDivisions.push("grow-out");
  const staffFishTabs: FishTab[] = [
    ...(viewerPermissions.fishHatchery ? (["hatchery"] as FishTab[]) : []),
    ...(viewerPermissions.fishGrowout ? (["grow-out"] as FishTab[]) : []),
    ...(fishSalesDivisions.length > 0 ? (["sales"] as FishTab[]) : []),
  ];
  const fishTabs: FishTab[] = isAdmin
    ? FISH_TABS.map((item) => item.id)
    : accessFarm === "fish" && staffFishTabs.length === 0
      ? ["hatchery", "grow-out"]
      : staffFishTabs;
  // Never leave the fish farm pointing at a section this account cannot open.
  const activeFishTab: FishTab = fishTabs.includes(fishTab) ? fishTab : fishTabs[0] ?? "hatchery";
  // The open farm decides which targets and notifications the manager shows.
  const taskScope: TaskScope =
    module === "poultry"
      ? "poultry"
      : module === "fish"
        ? activeFishTab === "grow-out"
          ? "grow-out"
          : "hatchery"
        : "hydroponics";
  // Fish arms offered on the farm picker, including a sales-only grant.
  const fishDivisions: ("hatchery" | "grow-out")[] = [
    ...(fishTabs.includes("hatchery") || fishSalesDivisions.includes("hatchery")
      ? (["hatchery"] as const)
      : []),
    ...(fishTabs.includes("grow-out") || fishSalesDivisions.includes("grow-out")
      ? (["grow-out"] as const)
      : []),
  ];
  // Poultry sections follow the poultry switch, which stays on by default.
  const poultryTabs: PoultryTab[] = POULTRY_TABS.filter(
    (item) =>
      (!item.adminOnly || isAdmin) &&
      (!(item.id === "sales" || item.id === "credit") || viewerPermissions.poultrySales),
  ).map((item) => item.id);
  const activePoultryTab: PoultryTab = poultryTabs.includes(poultryTab)
    ? poultryTab
    : poultryTabs[0] ?? "daily";
  const allowedFarms: AppModule[] =
    isAdmin || accessFarm === "all"
      ? fishTabs.length > 0
        ? ["hydroponics", "poultry", "fish"]
        : ["hydroponics", "poultry"]
      : accessFarm === "fish"
        ? ["fish"]
        : [accessFarm];

  if (!module || !allowedFarms.includes(module)) {
    return (
      <FarmPicker
        farms={allowedFarms}
        farmName={farm.name}
        userName={session.user.name}
        poultryLocations={poultryLocations}
        canManageLocations={isAdmin || accessFarm === "poultry"}
        onSelect={(farm, locationId) => {
          setModule(farm);
          if (locationId) setActivePoultryLocationId(locationId);
          setNavOpen(false);
        }}
        fishDivisions={fishDivisions}
        onSelectFish={(division) => {
          setModule("fish");
          // A sales-only grant opens the sales section for that arm.
          setFishTab(fishTabs.includes(division) ? division : "sales");
          setNavOpen(false);
        }}
        onAddLocation={addPoultryLocation}
        onRemoveLocation={removePoultryLocation}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const pageTitle =
    module === "poultry"
      ? "Poultry"
      : module === "fish"
        ? "Fish farm"
      : !isAdmin
        ? "My workspace"
        : cropTab === "dashboard"
        ? "Farm overview"
        : cropTab === "targets"
          ? "Weekly targets & to-dos"
          : cropTab === "production"
            ? "Crop production"
            : cropTab === "sales"
              ? "Sales & distribution"
              : cropTab === "credit"
                ? "Credit & follow-up"
                : cropTab === "expenses"
                  ? "Expenses & wallets"
                  : "Salaries & team";
  const branchName = viewerStaff
    ? branches.find((branch) => branch.id === viewerStaff.branchId)?.name ?? null
    : null;
  const initials = session.user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("") || "HF";
  const pendingPickups = pickups.filter((pickup) => pickup.status === "pending").length;

  return (
    <div
      className={`app-shell ${navOpen ? "nav-open" : ""} ${
        proActive ? "" : "app-shell--with-ads"
      }`}
    >
      <button
        type="button"
        className="nav-scrim"
        aria-label="Close menu"
        tabIndex={navOpen ? 0 : -1}
        onClick={() => setNavOpen(false)}
      />

      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">
            {farm.logo ? (
              <img src={farm.logo} alt="" />
            ) : (
              (farm.name.trim()[0] || "F").toUpperCase()
            )}
          </span>
          <div>
            <strong>{farm.name || "Your farm"}</strong>
            <span>{farm.location || "Farm operations"}</span>
          </div>
          <button
            type="button"
            className="nav-close"
            aria-label="Close menu"
            onClick={() => setNavOpen(false)}
          >
            ×
          </button>
        </div>

        <div className="farm-current">
          <div>
            <span className="farm-current-label">Current farm</span>
            <strong>
              {module === "hydroponics"
                ? "🌿 Hydroponics"
                : module === "poultry"
                  ? `🐔 ${activePoultryLocation?.name ?? "Poultry"}`
                  : "🐟 Fish farm"}
            </strong>
          </div>
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setModule(null);
              setNavOpen(false);
            }}
          >
            Switch farm
          </button>
        </div>

        {module === "hydroponics" && isAdmin ? (
          <nav className="side-nav" aria-label="Hydroponics sections">
            <p className="nav-group-label">Overview</p>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "dashboard" ? "page" : undefined}
              onClick={() => {
                setCropTab("dashboard");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                ◧
              </span>
              <span>Dashboard</span>
              {pendingPickups > 0 ? (
                <span className="side-nav-badge">{pendingPickups}</span>
              ) : null}
            </button>

            <p className="nav-group-label">Plan</p>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "targets" ? "page" : undefined}
              onClick={() => {
                setCropTab("targets");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                ◎
              </span>
              <span>Targets &amp; To-Do</span>
              {targetAlerts > 0 ? <span className="side-nav-badge">{targetAlerts}</span> : null}
            </button>

            <p className="nav-group-label">Grow</p>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "production" ? "page" : undefined}
              onClick={() => {
                setCropTab("production");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                🌿
              </span>
              <span>Production</span>
            </button>

            <p className="nav-group-label">Sell</p>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "sales" ? "page" : undefined}
              onClick={() => {
                setCropTab("sales");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                ₵
              </span>
              <span>Sales &amp; distribution</span>
            </button>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "credit" ? "page" : undefined}
              onClick={() => {
                setCropTab("credit");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                🧾
              </span>
              <span>Credit &amp; follow-up</span>
              {debtorCount > 0 ? <span className="side-nav-badge">{debtorCount}</span> : null}
            </button>

            <p className="nav-group-label">Money &amp; team</p>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "expenses" ? "page" : undefined}
              onClick={() => {
                setCropTab("expenses");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                ▤
              </span>
              <span>Expenses &amp; wallets</span>
            </button>
            <button
              type="button"
              className="side-nav-item"
              aria-current={cropTab === "salaries" ? "page" : undefined}
              onClick={() => {
                setCropTab("salaries");
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                👷
              </span>
              <span>Salaries &amp; team</span>
            </button>
          </nav>
        ) : module === "poultry" ? (
          <nav className="side-nav" aria-label="Poultry sections">
            <p className="nav-group-label">Poultry</p>
            {POULTRY_TABS.filter((item) => poultryTabs.includes(item.id)).map((item) => (
              <button
                key={item.id}
                type="button"
                className="side-nav-item"
                aria-current={activePoultryTab === item.id ? "page" : undefined}
                onClick={() => {
                  setPoultryTab(item.id);
                  setNavOpen(false);
                }}
              >
                <span className="side-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        ) : module === "fish" ? (
          <nav className="side-nav" aria-label="Fish farm sections">
            <p className="nav-group-label">Fish farm</p>
            {FISH_TABS.filter((item) => fishTabs.includes(item.id)).map((item) => (
              <button
                key={item.id}
                type="button"
                className="side-nav-item"
                aria-current={activeFishTab === item.id ? "page" : undefined}
                onClick={() => {
                  setFishTab(item.id);
                  setNavOpen(false);
                }}
              >
                <span className="side-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        ) : (
          <p className="nav-hint">
            Your workspace opens with the tools your staff role allows. Everything you capture
            saves on this device — tap Sync to share it with the farm.
          </p>
        )}

        <div className="sidebar-extras">
          {isAdmin ? (
            <button
              type="button"
              className="side-nav-item"
              onClick={() => {
                setTaskManagerOpen(true);
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                🎯
              </span>
              <span>Targets &amp; notifications</span>
            </button>
          ) : null}
          <button
            type="button"
            className="side-nav-item"
            onClick={() => {
              setMarketOpen(true);
              setNavOpen(false);
            }}
          >
            <span className="side-nav-icon" aria-hidden="true">
              🛒
            </span>
            <span>Supplies &amp; Market</span>
          </button>
          {isAdmin ? (
            <button
              type="button"
              className="side-nav-item"
              onClick={() => {
                setAdminSettingsOpen(true);
                setNavOpen(false);
              }}
            >
              <span className="side-nav-icon" aria-hidden="true">
                ⚙️
              </span>
              <span>Admin settings</span>
              {!proActive ? <span className="side-nav-badge">PRO</span> : null}
            </button>
          ) : null}
        </div>

        <div className="sidebar-foot">
          <SyncBar
            online={online}
            busy={syncBusy}
            pending={pendingSaves}
            lastSyncedAt={syncSettings.lastSyncedAt}
            error={syncError}
            message={syncMessage}
            onSync={() => void handleSync()}
          />

          {isAdmin ? (
            <label className="owner-rest-toggle owner-rest-toggle--side">
              <input
                type="checkbox"
                checked={ownerRest}
                onChange={(event) => setOwnerRest(event.target.checked)}
              />
              🛌 Owner Rest / Delegate
            </label>
          ) : null}
          {isAdmin ? (
            <p className="nav-hint owner-rest-note">
              Owner Rest lends the Operations Director the owner&apos;s full financials while you
              are away. Switch it off when you are back.
            </p>
          ) : null}

          <div className="account-card">
            {session.user.picture ? (
              <img
                className="avatar avatar--photo"
                src={session.user.picture}
                alt=""
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="avatar" aria-hidden="true">
                {initials}
              </span>
            )}
            <div className="account-copy">
              <strong>{session.user.name}</strong>
              <span>
                {isAdmin ? "Admin" : viewerStaff?.jobTitle ?? "Staff"}
                {branchName ? ` · ${branchName}` : ""}
              </span>
            </div>
            <button type="button" className="link-button" onClick={() => void handleSignOut()}>
              Sign out
            </button>
          </div>

          {isAdmin ? (
            <details className="side-tools">
              <summary>Device tools</summary>
              <button
                type="button"
                className="button-ghost button-ghost--small"
                onClick={loadSampleData}
              >
                Load sample data
              </button>
            </details>
          ) : null}
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button
            type="button"
            className="menu-button"
            aria-label="Open menu"
            onClick={() => setNavOpen(true)}
          >
            ☰
          </button>
          <div className="topbar-heading">
            <p className="eyebrow">
              {`${farm.name || "Farm operations"} · ${
                module === "poultry"
                  ? `Poultry · ${activePoultryLocation?.name ?? ""}`
                  : module === "fish"
                    ? "Fish farm"
                    : "Hydroponics"
              }`}
            </p>
            <h1>{pageTitle}</h1>
          </div>
          <div className="topbar-actions">
            {pendingPickups > 0 && allowedFarms.includes("hydroponics") ? (
              <button
                type="button"
                className="pickup-alert"
                onClick={() => {
                  setModule("hydroponics");
                  setCropTab("dashboard");
                }}
              >
                📦 {pendingPickups} {pendingPickups === 1 ? "pickup" : "pickups"} waiting
              </button>
            ) : null}
            {!online ? <span className="offline-chip">Offline</span> : null}
            {isAdmin && module === "hydroponics" ? (
              <button
                type="button"
                className="admin-report-button"
                onClick={() => setReportOpen(true)}
              >
                📄 PDF report
              </button>
            ) : null}
            {module === "poultry" && (isAdmin || accessFarm === "poultry") ? (
              <button
                type="button"
                className="admin-report-button"
                onClick={() => setPoultryReportOpen(true)}
              >
                📄 Poultry PDF
              </button>
            ) : null}
          </div>
        </header>

        {module === "poultry" ? (
          <PoultryPanel
            sales={poultrySalesHere}
            logs={poultryLogsHere}
            expenses={poultryExpensesHere}
            capital={poultryCapitalHere}
            expenseItems={poultryExpenseItems}
            flock={poultryFlock}
            birdSales={poultryBirdSalesHere}
            batches={poultryBatchesHere}
            taskChecks={poultryTaskChecks}
            location={activePoultryLocation ?? { id: "poultry", name: "Poultry farm" }}
            tab={activePoultryTab}
            onTabChange={setPoultryTab}
            allowedTabs={poultryTabs}
            dailyUnlocked={proActive}
            onUnlockPro={() => requestPro("the Poultry daily schedule", () => undefined)}
            accounts={accounts}
            accountsError={accountsError}
            isAdmin={isAdmin}
            onOpenReceipt={setPoultryReceiptId}
            onCreateAccount={handleCreateAccount}
            onResetAccount={handleResetAccountPassword}
            onRemoveAccount={handleRemoveAccount}
            onRefreshAccounts={() => {
              if (session) void reloadAccounts(session.token);
            }}
            onAddSale={addPoultrySale}
            onRemoveSale={removePoultrySale}
            onAddLog={addPoultryLog}
            onRemoveLog={removePoultryLog}
            onAddExpense={addPoultryExpense}
            onRemoveExpense={removePoultryExpense}
            onAddCapital={addPoultryCapital}
            onRemoveCapital={removePoultryCapital}
            onAddExpenseItem={addPoultryExpenseItem}
            onAddBirdSale={addPoultryBirdSale}
            onRemoveBirdSale={removePoultryBirdSale}
            onSaveFlock={savePoultryFlock}
            onAddBatch={addPoultryBatch}
            onSaveBatch={savePoultryBatch}
            onToggleTask={togglePoultryTask}
          />
        ) : module === "fish" ? (
          <FishFarmPanel
            tab={activeFishTab}
            onTabChange={setFishTab}
            allowedTabs={fishTabs}
            salesDivisions={fishSalesDivisions}
            fishTypes={fishTypes}
            hatchery={fishHatcheryBatches}
            growout={fishGrowoutBatches}
            sales={fishSales}
            expenses={fishExpenses}
            isAdmin={isAdmin}
            onAddFishType={addFishType}
            onAddHatcheryBatch={addFishHatcheryBatch}
            onRemoveHatcheryBatch={removeFishHatcheryBatch}
            onAddGrowoutBatch={addFishGrowoutBatch}
            onRemoveGrowoutBatch={removeFishGrowoutBatch}
            onAddSale={addFishSale}
            onRemoveSale={removeFishSale}
            onReceivePayment={receiveFishPayment}
            onAddExpense={addFishExpense}
            onRemoveExpense={removeFishExpense}
            onOpenReceipt={setFishReceiptId}
            onOpenClientReceipt={(division, customerKey) =>
              setFishStatement({ division, customerKey })
            }
          />
        ) : viewerStaff ? (
          <StaffDashboard
            member={viewerStaff}
            permissions={viewerPermissions}
            ownerRest={ownerRest}
            farm={farm}
            payslips={payslips.filter((payslip) => payslip.staffId === viewerStaff.id)}
            targets={targets}
            records={records}
            sales={sales}
            expenses={expenses}
            ledger={walletLedger}
            crops={crops}
            assets={assets}
            opsLogs={opsLogs}
            orders={orders}
            onCheckIn={checkInTargetTask}
            onAddOpsLog={addOpsLog}
            onRemoveOpsLog={removeOpsLog}
            onAddOrder={addOrder}
            onRemoveOrder={removeOrder}
            onAddExpense={addExpense}
            onLogAssetSale={logAssetSale}
          />
        ) : isAdmin ? (
          <>
        <BranchSwitcher
          branches={branches}
          activeBranchId={activeBranchId}
          entryCounts={branchEntryCounts}
          onSwitch={setActiveBranchId}
          onAddBranch={addBranch}
          onRemoveBranch={removeBranch}
        />

        <HarvestAlerts crops={crops} records={records} />

        {cropTab === "production" || cropTab === "sales" ? (
          <section className="crop-section">
            <div className="crop-section-head">
              <h2 className="section-label">Crop filter</h2>
              <p className="crop-filter-hint">
                {activeCrop
                  ? `${activeCrop.name} selected — showing this crop only.`
                  : "All crops shown. Pick a crop to log planting entries and sales."}
              </p>
            </div>
            <CropToggles
              crops={crops}
              activeCropId={activeCropId}
              records={records}
              onToggle={toggleCrop}
              onSelectAll={() => setActiveCropId(null)}
              onAddCrop={addCrop}
              onRemoveCrop={removeCrop}
            />
            <p className="crop-filter-hint crop-admin-hint">
              Admin: “+ Add crop” creates a new crop record. “Remove” beside a crop deletes it and
              its records after a confirmation, and the Undo button puts it back.
            </p>
          </section>
        ) : null}

        {cropTab === "dashboard" ? (
          <>
            <BoxPickupsTracker
              pickups={pickups}
              error={pickupError}
              busyId={pickupBusyId}
              shareUrl={`${window.location.origin}/?mode=pickup`}
              proUnlocked={proActive}
              onUnlock={() => requestPro("the Shareable Box Pickup Portal", () => undefined)}
              onComplete={(pickup) => void markPickupCollected(pickup)}
              onRefresh={refreshPickups}
            />
            <DashboardPanel
              crops={crops}
              sales={sales}
              expenses={expenses}
              branches={branches}
              activeBranchId={activeBranchId}
              ledger={walletLedger}
            />
          </>
        ) : cropTab === "targets" ? (
          <AdminTargets
            state={targets}
            records={records}
            sales={sales}
            expenses={expenses}
            ledger={walletLedger}
            branches={branches}
            activeBranchId={activeBranchId}
            canEdit={isAdmin}
            checkIns={targets.teamCheckIns}
            onToggleTask={toggleTargetTask}
            onDismissAlerts={dismissTargetAlerts}
            onToggleMilestone={toggleTargetMilestone}
            onSaveConfig={saveTargetConfig}
            onReset={resetTargets}
            includeRecurring={proActive}
          />
        ) : cropTab === "credit" ? (
          <CreditPanel
            sales={branchSales}
            crops={crops}
            branches={branches}
            scopeLabel={
              activeBranchId
                ? branches.find((branch) => branch.id === activeBranchId)?.name ?? "This branch"
                : "All branches"
            }
            onOpenStatement={(key) => openStatement(key, "receipt")}
            onOpenReceipt={setReceiptSaleId}
          />
        ) : cropTab === "expenses" ? (
          <ExpensesPanel
            farm={farm}
            onUpdateFarm={updateFarm}
            expenses={branchExpenses}
            allExpenses={expenses}
            allSales={sales}
            branches={branches}
            activeBranchId={activeBranchId}
            categories={expenseCategories}
            salesTotal={salesTotals.totalSales}
            ledger={walletLedger}
            walletConfig={wallets}
            completedSales={completedSales}
            creditSales={creditSales}
            investments={investments}
            canEdit={isAdmin}
            onAddExpense={addExpense}
            onApproveExpense={approveExpense}
            onUpdateExpense={updateExpense}
            onRemoveExpense={removeExpense}
            onAddCategory={addExpenseCategory}
            onSaveWalletConfig={saveWalletConfig}
            onAddInvestment={addInvestment}
            onRepayInvestment={repayInvestment}
            onRemoveInvestment={removeInvestment}
            assets={assets}
            specialPartners={specialPartners}
            onSetupAsset={setupAsset}
            onLogAssetSale={logAssetSale}
            onRemoveAssetSale={removeAssetSale}
            onRepayAssetCredit={repayAssetCredit}
            onAssetMaintenance={addAssetMaintenance}
            onPayAssetShare={payAssetShare}
          />
        ) : cropTab === "salaries" ? (
          <SalariesPanel
            staff={staff}
            payslips={payslips}
            bonuses={bonuses}
            branches={branches}
            defaultBranchId={activeBranchId ?? branches[0]?.id ?? ""}
            salaryWallet={companySalaryWallet}
            reserveWallet={companyReserveWallet}
            farm={farm}
            proUnlocked={proActive}
            onRequirePro={(run) => requestRewarded("the payroll sheet download", run)}
            canEdit={isAdmin}
            onAddStaff={addStaff}
            onUpdateStaff={updateStaff}
            onApproveStaff={approveStaff}
            onApproveAllStaff={approveAllStaff}
            onRemoveStaff={removeStaff}
            onPaySalaries={paySalaries}
            onAddBonus={addBonus}
            onPayBonus={payBonus}
            onRemoveBonus={removeBonus}
            onToggleSpecialPartner={toggleSpecialPartner}
            assets={assets}
            assetExpenses={expenses}
            accounts={accounts}
            accountsError={accountsError}
            onCreateAccount={handleCreateAccount}
            onResetAccountPassword={handleResetAccountPassword}
            onRemoveAccount={handleRemoveAccount}
            onRefreshAccounts={() => {
              if (session) void reloadAccounts(session.token);
            }}
            invites={staffInvites}
            invitesError={invitesError}
            invitesBusy={invitesBusy}
            onCreateInvite={handleCreateInvite}
            onRefreshInvites={() => {
              if (session) void reloadInvites(session.token);
            }}
          />
        ) : cropTab === "production" ? (
          <>
            {activeCrop && record ? (
              <CropPanel
                crop={activeCrop}
                record={record}
                plastics={plastics}
                onAddEntry={addPlantingEntry}
                onUpdateEntry={updatePlantingEntry}
                onRemoveEntry={removePlantingEntry}
                onAddLoss={addLossEntry}
                onRemoveLoss={removeLossEntry}
                onUpdate={updateRecord}
              />
            ) : (
              <AllCropsProduction
                crops={crops}
                records={records}
                plastics={plastics}
                collections={collections}
                discards={discards}
                onSelectCrop={setActiveCropId}
              />
            )}

            <InventoryPanel
              plastics={plastics}
              collections={collections}
              discards={discards}
              onAddPlastic={addPlastic}
              onRemovePlastic={removePlastic}
              onLogCollection={logCollection}
              onRemoveCollection={removeCollection}
              onLogDiscard={logDiscard}
              onRemoveDiscard={removeDiscard}
            />
          </>
        ) : activeCrop ? (
          <>
            <SalesPanel
              crop={activeCrop}
              sales={cropSales}
              farm={farm}
              branches={branches}
              defaultBranchId={activeBranchId ?? branches[0]?.id ?? ""}
              onAddSale={addSale}
              onUpdateSale={updateSale}
              onRemoveSale={removeSale}
              onUpdateFarm={updateFarm}
              onOpenReceipt={setReceiptSaleId}
            />
            <CustomerReceipts
              sales={cropSales}
              scopeLabel={`${activeCrop.name} customers`}
              onGenerate={openStatement}
            />
          </>
        ) : (
          <>
            <AllCropsSales
              crops={crops}
              sales={branchSales}
              onOpenReceipt={setReceiptSaleId}
              onSelectCrop={setActiveCropId}
            />
            <CustomerReceipts
              sales={branchSales}
              scopeLabel="All customers across every crop"
              onGenerate={openStatement}
            />
          </>
        )}
          </>
        ) : (
          <PendingProfile
            online={online}
            busy={syncBusy}
            onSync={() => void handleSync()}
            onSignOut={() => void handleSignOut()}
          />
        )}
      </div>

      {isAdmin && module === "hydroponics" ? (
        <nav className="mobile-nav" aria-label="Quick navigation">
          {MOBILE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="mobile-nav-item"
              aria-current={cropTab === tab.id ? "page" : undefined}
              onClick={() => setCropTab(tab.id)}
            >
              <span aria-hidden="true">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
          <button type="button" className="mobile-nav-item" onClick={() => setNavOpen(true)}>
            <span aria-hidden="true">☰</span>
            More
          </button>
        </nav>
      ) : null}

      {module === "poultry" ? (
        <nav className="mobile-nav" aria-label="Poultry quick navigation">
          {POULTRY_TABS.filter((item) => poultryTabs.includes(item.id))
            .slice(0, 4)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                className="mobile-nav-item"
                aria-current={activePoultryTab === item.id ? "page" : undefined}
                onClick={() => setPoultryTab(item.id)}
              >
                <span aria-hidden="true">{item.icon}</span>
                {item.label.split(" ")[0]}
              </button>
            ))}
          <button type="button" className="mobile-nav-item" onClick={() => setNavOpen(true)}>
            <span aria-hidden="true">☰</span>
            Menu
          </button>
        </nav>
      ) : null}

      {receiptSale && receiptCrop ? (
        <ReceiptModal
          sale={receiptSale}
          crop={receiptCrop}
          farm={farm}
          proUnlocked={proActive}
          onRequirePro={(run) => requestPro("Branded PDF receipts", run)}
          onClose={() => setReceiptSaleId(null)}
        />
      ) : null}

      {reportOpen && isAdmin ? (
        <ReportModal
          data={{ farm, branches, crops, sales, expenses, payslips, records, plastics, collections, discards, opsLogs, orders, staff }}
          proUnlocked={proActive}
          onRequirePro={(run) => requestRewarded("the detailed PDF report", run)}
          onClose={() => setReportOpen(false)}
        />
      ) : null}

      {poultryReceipt ? (
        <PoultryReceiptModal
          sale={poultryReceipt}
          farm={farm}
          locationName={activePoultryLocation?.name ?? "Poultry farm"}
          proUnlocked={proActive}
          onRequirePro={(run) => requestPro("Branded PDF receipts", run)}
          onClose={() => setPoultryReceiptId(null)}
        />
      ) : null}

      {fishReceipt ? (
        <FishReceiptModal
          sale={fishReceipt}
          farm={farm}
          proUnlocked={proActive}
          onRequirePro={(run) => requestPro("Branded PDF receipts", run)}
          onClose={() => setFishReceiptId(null)}
        />
      ) : null}

      {fishStatement && fishStatementCustomer ? (
        <FishStatementModal
          customer={fishStatementCustomer}
          division={fishStatement.division}
          farm={farm}
          proUnlocked={proActive}
          onRequirePro={(run) => requestPro("Branded PDF receipts", run)}
          onClose={() => setFishStatement(null)}
        />
      ) : null}

      {poultryReportOpen && activePoultryLocation ? (
        <PoultryReportModal
          data={{
            farm,
            location: activePoultryLocation,
            sales: poultrySalesHere,
            birdSales: poultryBirdSalesHere,
            logs: poultryLogsHere,
            expenses: poultryExpensesHere,
            capital: poultryCapitalHere,
            batches: poultryBatchesHere,
          }}
          proUnlocked={proActive}
          onRequirePro={(run) => requestRewarded("the detailed poultry PDF report", run)}
          onClose={() => setPoultryReportOpen(false)}
        />
      ) : null}

      {statementCustomer ? (
        <StatementModal
          customer={statementCustomer}
          crops={crops}
          farm={farm}
          mode={statementMode}
          onChangeMode={setStatementMode}
          proUnlocked={proActive}
          onRequirePro={(run) => requestPro("Branded PDF receipts", run)}
          onClose={() => setStatementKey(null)}
        />
      ) : null}

      {marketOpen ? (
        <MarketPanel listings={marketListings} onClose={() => setMarketOpen(false)} />
      ) : null}

      {taskManagerOpen ? (
        <TaskManagerPanel
          scope={taskScope}
          tasks={customTasks}
          isProFarm={proActive}
          onAddTask={addCustomTask}
          onUpdateTask={updateCustomTask}
          onRemoveTask={removeCustomTask}
          onImportTemplate={importProTemplate}
          onUnlockPro={(reason) => requestPro(reason, () => undefined)}
          onClose={() => setTaskManagerOpen(false)}
        />
      ) : null}

      {adminSettingsOpen && isAdmin ? (
        <AdminSettingsPanel
          user={session.user}
          onLinkGoogle={handleLinkGoogle}
          onUnlinkGoogle={handleUnlinkGoogle}
          isProFarm={proActive}
          proUnlockedAt={proUnlockedAt}
          isMasterFarm={isMasterFarm}
          farmName={farm.name}
          listings={marketListings}
          onUnlockWithPin={unlockWithMasterPin}
          onPurchasePro={handlePurchasePro}
          onRestorePro={handleRestorePro}
          onAddListing={addMarketListing}
          onUpdateListing={updateMarketListing}
          onRemoveListing={removeMarketListing}
          onClose={() => setAdminSettingsOpen(false)}
        />
      ) : null}

      <ProPaywallDialog
        open={proRequest !== null}
        reason={proRequest?.reason ?? "Pro"}
        mode={proRequest?.mode ?? "pro"}
        onClose={() => setProRequest(null)}
        onRewarded={handleRewardedUnlock}
        onPurchase={handlePurchasePro}
        onRestore={handleRestorePro}
      />

      {!proActive ? (
        <AdBannerSlot onRemoveAds={() => requestPro("an ad-free farm", () => undefined)} />
      ) : null}

      {isAdmin && undoNotice ? (
        <div className="undo-toast" role="status" aria-live="polite">
          <span className="undo-toast-text">{undoNotice.label}</span>
          <button type="button" className="undo-toast-button" onClick={undoLastDelete}>
            Undo
          </button>
          <button
            type="button"
            className="undo-toast-close"
            aria-label="Dismiss undo"
            onClick={() => setUndoNotice(null)}
          >
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** A staff sign-in whose staff record has not reached this device yet. */
function PendingProfile({
  online,
  busy,
  onSync,
  onSignOut,
}: {
  online: boolean;
  busy: boolean;
  onSync: () => void;
  onSignOut: () => void;
}) {
  return (
    <section className="pending-profile">
      <h2>Your staff record is not on this device yet</h2>
      <p>
        Your branch and feature access come from your staff record. {online
          ? "Tap Sync now to pull it from the team copy."
          : "Reconnect to the internet, then tap Sync now to pull it."}
      </p>
      <div className="pending-profile-actions">
        <button type="button" className="button-primary" onClick={onSync} disabled={busy}>
          {busy ? "Syncing…" : "Sync now"}
        </button>
        <button type="button" className="button-ghost" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </section>
  );
}
