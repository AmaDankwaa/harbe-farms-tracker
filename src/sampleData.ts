import type { StoredState } from "./storage";
import { defaultTargetsState } from "./targets";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_FARM,
  DEFAULT_FISH_TYPES,
  DEFAULT_PLANTS_PER_BOX,
  DEFAULT_POULTRY_EXPENSE_ITEMS,
  DEFAULT_POULTRY_FLOCK,
  DEFAULT_POULTRY_LOCATIONS,
  DEFAULT_WALLET_CONFIG,
  FIRST_RECEIPT_NUMBER,
  createRecord,
  defaultRevenueAsset,
  monthKey,
  newCollectionEntry,
  newDiscardEntry,
  newExpense,
  newLossEntry,
  newPlantingEntry,
  newSale,
  type AnnualBonus,
  type CropRecord,
  type Expense,
  type Investment,
  type Payslip,
  type Sale,
  type Staff,
} from "./types";

function monthOffset(offset: number): string {
  const date = new Date();
  date.setMonth(date.getMonth() + offset);
  return monthKey(date);
}

function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function batch(
  plasticId: string,
  boxesPlanted: number,
  plantsPerBox: number,
  days: number,
): CropRecord["plantingEntries"][number] {
  return newPlantingEntry({
    plasticId,
    boxesPlanted,
    plantsPerBox,
    datePlanted: daysAgo(days),
  });
}

/**
 * Placeholder farm used the first time the app opens (and by “Load sample data”).
 * Two crops, real-ish prices in cedis, a paid invoice, a credit invoice with VAT,
 * and a proforma-ready customer account.
 */
export function createSampleState(): StoredState {
  const lettuce: CropRecord = {
    ...createRecord(),
    boxProtectorsInstalled: 58,
    plantingEntries: [
      batch("standard-box", 45, DEFAULT_PLANTS_PER_BOX, 10),
      batch("lettuce-crate", 25, DEFAULT_PLANTS_PER_BOX, 62),
    ],
    lossEntries: [
      newLossEntry({ quantity: 6, reasonId: "stunted", note: "" }),
      newLossEntry({ quantity: 2, reasonId: "pest", note: "" }),
    ],
  };

  const kale: CropRecord = {
    ...createRecord(),
    boxProtectorsInstalled: 32,
    plantingEntries: [batch("standard-box", 40, 5, 45)],
    lossEntries: [
      newLossEntry({ quantity: 4, reasonId: "pest", note: "" }),
      newLossEntry({ quantity: 3, reasonId: "elongated", note: "" }),
    ],
  };

  const collections = [
    newCollectionEntry("standard-box", 120, 6.5),
    newCollectionEntry("lettuce-crate", 60, 4.5),
    newCollectionEntry("standard-box", 40, 6.5),
  ];

  const discards = [
    newDiscardEntry({ plasticId: "standard-box", quantity: 6, reasonId: "weak", note: "" }),
    newDiscardEntry({
      plasticId: "lettuce-crate",
      quantity: 3,
      reasonId: "punctured",
      note: "",
    }),
    newDiscardEntry({
      plasticId: "standard-box",
      quantity: 2,
      reasonId: "other",
      note: "Crushed in transit",
    }),
  ];

  const sales: Sale[] = [
    newSale(
      {
        cropId: "lettuce",
        quantity: 20,
        unitPrice: 25,
        discount: 0,
        vatRate: 0,
        cashAmount: 500,
        dateSold: daysAgo(12),
        customerName: "Makola Fresh Market",
        customerContact: "024 555 0198",
        branchId: "main-branch",
      },
      FIRST_RECEIPT_NUMBER,
    ),
    newSale(
      {
        cropId: "kale",
        quantity: 15,
        unitPrice: 30,
        discount: 20,
        vatRate: 15,
        cashAmount: 350,
        dateSold: daysAgo(8),
        customerName: "Accra Greens Restaurant",
        customerContact: "020 444 7712",
        branchId: "main-branch",
      },
      FIRST_RECEIPT_NUMBER + 1,
    ),
    newSale(
      {
        cropId: "lettuce",
        quantity: 10,
        unitPrice: 28,
        discount: 0,
        vatRate: 0,
        cashAmount: 180,
        dateSold: daysAgo(4),
        customerName: "Makola Fresh Market",
        customerContact: "024 555 0198",
        branchId: "kumasi-branch",
      },
      FIRST_RECEIPT_NUMBER + 2,
    ),
    newSale(
      {
        cropId: "kale",
        quantity: 8,
        unitPrice: 30,
        discount: 0,
        vatRate: 0,
        cashAmount: 240,
        dateSold: daysAgo(2),
        customerName: "Accra Greens Restaurant",
        customerContact: "020 444 7712",
        branchId: "takoradi-branch",
      },
      FIRST_RECEIPT_NUMBER + 3,
    ),
  ];

  const expenses: Expense[] = [
    newExpense({
      category: "Nutrient Solution",
      item: "Hydroponic A+B nutrient, 20 L",
      amount: 480,
      datePurchased: daysAgo(26),
      notes: "AgroPlus Supplies",
      branchId: "main-branch",
    }),
    newExpense({
      category: "Planting Cups",
      item: "Seedling cups, 500 pcs",
      amount: 220,
      datePurchased: daysAgo(22),
      notes: "Kumasi Agro Depot",
      branchId: "kumasi-branch",
    }),
    newExpense({
      category: "Water",
      item: "Irrigation water — monthly bill",
      amount: 150,
      datePurchased: daysAgo(18),
      notes: "GWCL",
      branchId: "main-branch",
    }),
    newExpense({
      category: "Transportation",
      item: "Delivery run to Makola market",
      amount: 120,
      datePurchased: daysAgo(9),
      notes: "Farm pickup",
      branchId: "takoradi-branch",
    }),
    newExpense({
      category: "Employee Commission",
      item: "Sales commission — week 46",
      amount: 180,
      datePurchased: daysAgo(3),
      notes: "Paid to sales team",
      branchId: "main-branch",
    }),
    newExpense({
      category: "Water",
      item: "Borehole pump servicing",
      amount: 260,
      datePurchased: daysAgo(14),
      notes: "Kumasi branch",
      branchId: "kumasi-branch",
    }),
    newExpense({
      category: "Drilling Machine",
      item: "Drill bits replacement",
      amount: 340,
      datePurchased: daysAgo(6),
      notes: "Takoradi workshop",
      branchId: "takoradi-branch",
    }),
    newExpense({
      category: "Transportation",
      item: "Weekly market runs",
      amount: 210,
      datePurchased: daysAgo(1),
      notes: "Takoradi branch",
      branchId: "takoradi-branch",
    }),
    newExpense({
      category: "Box Protectors",
      item: "Box protectors, 400 pcs",
      amount: 680,
      datePurchased: daysAgo(35),
      notes: "Company building stock",
      branchId: "main-branch",
      walletId: "reserve",
    }),
    newExpense({
      category: "Packaging Plastics",
      item: "Packaging plastics, 10 rolls",
      amount: 320,
      datePurchased: daysAgo(11),
      notes: "Packaging supplier",
      branchId: "kumasi-branch",
      walletId: "planting",
    }),
    newExpense({
      category: "Assets",
      item: "Tricycle deposit",
      amount: 900,
      datePurchased: daysAgo(21),
      notes: "Delivery tricycle — part payment",
      branchId: "takoradi-branch",
      walletId: "reserve",
    }),
  ];

  const staff: Staff[] = [
    {
      id: "2610001",
      name: "Ama Owusu",
      jobTitle: "Site Supervisor",
      monthlySalary: 1800,
      salaryStatus: "approved",
      branchId: "main-branch",
      joinedAt: new Date().toISOString(),
    },
    {
      id: "2610002",
      name: "Kwesi Boateng",
      jobTitle: "Site Team Lead",
      monthlySalary: 1000,
      salaryStatus: "approved",
      branchId: "kumasi-branch",
      joinedAt: new Date().toISOString(),
    },
    {
      id: "2610003",
      name: "Efua Mensah",
      jobTitle: "Packing & Hygiene Officer",
      monthlySalary: 1000,
      salaryStatus: "approved",
      branchId: "takoradi-branch",
      joinedAt: new Date().toISOString(),
    },
  ];

  const payslips: Payslip[] = [
    {
      id: "payslip-sample-1",
      staffId: "2610001",
      staffName: "Ama Owusu",
      jobTitle: "Site Supervisor",
      month: monthOffset(-1),
      kind: "salary",
      label: `Salary — ${monthOffset(-1)}`,
      percent: 35,
      monthlySalary: 1800,
      walletAvailable: 246.64,
      amount: 86.32,
      branchId: "main-branch",
      paidAt: new Date().toISOString(),
    },
    {
      id: "payslip-sample-2",
      staffId: "2610002",
      staffName: "Kwesi Boateng",
      jobTitle: "Site Team Lead",
      month: monthOffset(-1),
      kind: "salary",
      label: `Salary — ${monthOffset(-1)}`,
      percent: 30,
      monthlySalary: 1000,
      walletAvailable: 246.64,
      amount: 73.99,
      branchId: "kumasi-branch",
      paidAt: new Date().toISOString(),
    },
  ];

  const bonuses: AnnualBonus[] = [
    {
      id: "bonus-sample-1",
      staffId: "2610001",
      label: "Year-end bonus",
      percent: 10,
      year: new Date().getFullYear(),
      paidPayslipId: null,
    },
  ];

  const investments: Investment[] = [
    {
      id: "investment-sample-1",
      investor: "Owner — Kofi Mensah",
      purpose: "Delivery tricycle for the Takoradi branch",
      amount: 5000,
      dateInvested: daysAgo(48),
      repayWallet: "reserve",
      repayments: [
        { id: "repayment-sample-1", amount: 800, date: daysAgo(14), note: "First repayment" },
      ],
      loggedAt: new Date().toISOString(),
    },
  ];

  return {
    crops: [
      { id: "lettuce", name: "Lettuce", emoji: "🥬" },
      { id: "kale", name: "Kale", emoji: "🥗" },
    ],
    activeCropId: null,
    branches: [
      { id: "main-branch", name: "Main branch — Accra" },
      { id: "kumasi-branch", name: "Kumasi branch" },
      { id: "takoradi-branch", name: "Takoradi branch" },
    ],
    activeBranchId: null,
    records: { lettuce, kale },
    plastics: [
      { id: "standard-box", name: "Standard box" },
      { id: "lettuce-crate", name: "Lettuce crate" },
    ],
    collections,
    discards,
    sales,
    expenses,
    expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
    wallets: DEFAULT_WALLET_CONFIG,
    staff,
    payslips,
    bonuses,
    investments,
    assets: [defaultRevenueAsset()],
    farm: {
      ...DEFAULT_FARM,
      name: "Sample Farm",
      details: "Fresh greens daily",
      phone: "024 555 0100",
      location: "Accra",
    },
    nextReceiptNumber: FIRST_RECEIPT_NUMBER + sales.length,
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
