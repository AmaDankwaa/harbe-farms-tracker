/**
 * Role-based access for the farm.
 *
 * Permissions are always derived from the employee's current staff record, never
 * from a cached login copy, so a saved promotion takes effect on the employee's
 * next render (and in other open tabs through the storage sync in App).
 */

export type FeatureKey =
  | "farmTargets"
  | "teamTasks"
  | "training"
  | "cropLogs"
  | "sorting"
  | "orders"
  | "poultrySales"
  | "fishHatchery"
  | "fishHatcherySales"
  | "fishGrowout"
  | "fishGrowoutSales"
  | "expenses"
  | "assetDriver"
  | "masterDirectory";

export const FEATURE_KEYS: FeatureKey[] = [
  "farmTargets",
  "teamTasks",
  "training",
  "cropLogs",
  "sorting",
  "orders",
  "poultrySales",
  "fishHatchery",
  "fishHatcherySales",
  "fishGrowout",
  "fishGrowoutSales",
  "expenses",
  "assetDriver",
  "masterDirectory",
];

export type FeaturePermissions = Record<FeatureKey, boolean>;

/** The farm a switch belongs to, so access is chosen farm by farm. */
export type FarmScope =
  | "farm"
  | "hydroponics"
  | "poultry"
  | "fish-hatchery"
  | "fish-grow-out";

export type FeatureDefinition = {
  key: FeatureKey;
  label: string;
  description: string;
  farm: FarmScope;
};

/** Heading order for the switches shown inside the employee edit form. */
export const FEATURE_GROUPS: { id: FarmScope; label: string; hint: string }[] = [
  { id: "farm", label: "Farm-wide", hint: "Tools that apply whichever farm the person opens." },
  { id: "hydroponics", label: "Hydroponics", hint: "Crop production, packing and orders." },
  { id: "poultry", label: "Poultry", hint: "Egg and bird sales for the chosen location." },
  { id: "fish-hatchery", label: "Fish hatchery", hint: "Hatchery batches and hatchery sales." },
  { id: "fish-grow-out", label: "Fish grow-out", hint: "Pond batches and grow-out sales." },
];

/** The switches shown inside the employee edit form, grouped by farm. */
export const FEATURES: FeatureDefinition[] = [
  {
    key: "farmTargets",
    label: "View Farm Weekly Targets (Counts Only)",
    description: "Weekly box and slot targets without cedi financials.",
    farm: "farm",
  },
  {
    key: "teamTasks",
    label: "Claim & Log Scheduled Team Tasks / Co-Work Check-In",
    description: "Complete team tasks, or mark yourself present as a co-worker.",
    farm: "farm",
  },
  {
    key: "training",
    label: "Training & Onboarding Logs",
    description: "Training sessions and onboarding records.",
    farm: "farm",
  },
  {
    key: "expenses",
    label: "Submit Farm Expenses (≤ GH₵ 50 auto-approved)",
    description: "Above GH₵ 50 waits for owner review before it touches a wallet.",
    farm: "farm",
  },
  {
    key: "assetDriver",
    label: "Aboboyaa Daily Net Remittance & 10% Maintenance Cap",
    description: "Driver remittance entry against the Aboboyaa asset.",
    farm: "farm",
  },
  {
    key: "masterDirectory",
    label: "Master Customer Directory & Full Financials",
    description: "Strictly the Founder/Owner, or the delegate while Owner Rest is ON.",
    farm: "farm",
  },
  {
    key: "cropLogs",
    label: "Crop Health, Greenhouse & Nutrient Logs",
    description: "Crop health, greenhouse and nutrient-solution records.",
    farm: "hydroponics",
  },
  {
    key: "sorting",
    label: "Harvest Sorting & Packaging Logs",
    description: "Grading, sorting and packaging check-ins.",
    farm: "hydroponics",
  },
  {
    key: "orders",
    label: "Log Customer Orders (Masked Directory)",
    description: "Order intake with customer phone numbers masked.",
    farm: "hydroponics",
  },
  {
    key: "poultrySales",
    label: "Poultry Sales & Credit",
    description: "Record egg and bird sales, open receipts and follow up customer credit.",
    farm: "poultry",
  },
  {
    key: "fishHatchery",
    label: "Hatchery Records — Egg Sets & Hatch Reminders",
    description: "Record hatchery batches and see hatch dates, reminders and counts.",
    farm: "fish-hatchery",
  },
  {
    key: "fishHatcherySales",
    label: "Hatchery Sales & Credit",
    description: "Record fish sales from hatchery batches, open receipts and follow up credit.",
    farm: "fish-hatchery",
  },
  {
    key: "fishGrowout",
    label: "Grow-out Records — Pond Stocking & Reminders",
    description: "Record grow-out batches and see stocking counts and reminders.",
    farm: "fish-grow-out",
  },
  {
    key: "fishGrowoutSales",
    label: "Grow-out Sales & Credit",
    description: "Record fish sales from grow-out ponds, open receipts and follow up credit.",
    farm: "fish-grow-out",
  },
];

const NO_ACCESS: FeaturePermissions = {
  farmTargets: false,
  teamTasks: false,
  cropLogs: false,
  sorting: false,
  training: false,
  poultrySales: false,
  fishHatchery: false,
  fishHatcherySales: false,
  fishGrowout: false,
  fishGrowoutSales: false,
  expenses: false,
  orders: false,
  assetDriver: false,
  masterDirectory: false,
};

/** Used when a staff sign-in has no matching staff record on this device yet. */
export const EMPTY_PERMISSIONS: FeaturePermissions = { ...NO_ACCESS };

function access(...keys: FeatureKey[]): FeaturePermissions {
  const permissions = { ...NO_ACCESS };
  for (const key of keys) permissions[key] = true;
  return permissions;
}

/** The nine job titles the access matrix is built around. */
export const JOB_TITLE_OPTIONS = [
  "Founder/Owner",
  "Operations Director",
  "Department Manager",
  "Greenhouse Agronomist",
  "Sales & Accounts",
  "Trainer",
  "Sorter",
  "General Farm Worker",
  "Driver",
] as const;

export type PermissionTitle = (typeof JOB_TITLE_OPTIONS)[number];

/** Any title whose role tool is unique to that title, so promotions cannot keep it. */
const TITLE_ONLY: FeatureKey[] = ["masterDirectory", "assetDriver"];

export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Poultry sales were open to every staff sign-in before the switches were split
 * by farm. They stay on by default so nothing a team member could already see
 * disappears; the owner can now switch them off person by person.
 */
function presetFor(title: string): FeaturePermissions {
  const permissions = rolePreset(title);
  permissions.poultrySales = true;
  return permissions;
}

function rolePreset(title: string): FeaturePermissions {
  const key = normalizeTitle(title);
  if (["founderowner", "founder", "owner", "founderoperator"].includes(key)) {
    return access(...FEATURE_KEYS);
  }
  if (key === "operationsdirector") {
    return access(
      "farmTargets",
      "teamTasks",
      "cropLogs",
      "fishHatchery",
      "fishHatcherySales",
      "fishGrowout",
      "fishGrowoutSales",
      "expenses",
      "orders",
    );
  }
  if (key === "departmentmanager") {
    return access(
      "farmTargets",
      "teamTasks",
      "cropLogs",
      "sorting",
      "training",
      "fishHatchery",
      "fishHatcherySales",
      "fishGrowout",
      "fishGrowoutSales",
      "expenses",
    );
  }
  if (key === "greenhouseagronomist") {
    return access("farmTargets", "teamTasks", "cropLogs");
  }
  if (["salesaccounts", "salesaccountsofficer", "b2bsalesaccountofficer"].includes(key)) {
    return access("farmTargets", "teamTasks", "expenses", "orders");
  }
  if (key === "trainer") return access("farmTargets", "teamTasks", "training");
  if (key === "sorter" || key === "packinghygieneofficer") {
    return access("farmTargets", "teamTasks", "sorting");
  }
  if (key === "driver" || key === "aboboyaariderlogisticsdriver") {
    return access("teamTasks", "assetDriver");
  }
  if (
    ["generalfarmworker", "farmworker", "juniorfarmhand", "siteteadlead", "leadoperationspartner"].includes(
      key,
    )
  ) {
    return access(
      "farmTargets",
      "teamTasks",
      "fishHatchery",
      "fishHatcherySales",
      "fishGrowout",
      "fishGrowoutSales",
    );
  }
  if (["sitesupervisor", "branchsitesupervisor"].includes(key)) {
    return access(
      "farmTargets",
      "teamTasks",
      "cropLogs",
      "fishHatchery",
      "fishHatcherySales",
      "fishGrowout",
      "fishGrowoutSales",
    );
  }
  return access("farmTargets", "teamTasks");
}

export function isOwnerTitle(title: string): boolean {
  return ["founderowner", "founder", "owner"].includes(normalizeTitle(title));
}

export function isDriverTitle(title: string): boolean {
  const key = normalizeTitle(title);
  return key === "driver" || key === "aboboyaariderlogisticsdriver";
}

/** Drivers earn commission from the Aboboyaa and are excluded from company payroll. */
export function onCompanyPayroll(member: { jobTitle: string }): boolean {
  return !isDriverTitle(member.jobTitle);
}

/** The feature switches a brand-new employee gets for their title. */
export function defaultPermissionsForTitle(title: string): FeaturePermissions {
  return { ...presetFor(title) };
}

export type PromotionStaff = {
  jobTitle: string;
  permissions?: FeaturePermissions;
  promotionHistory?: PromotionEntry[];
  specialPartner?: boolean;
};

/**
 * A promotion keeps the new title's tools plus any operational tool the person
 * already had. Only title-exclusive tools (master directory, driver remittance)
 * are dropped, so a worker promoted to Sorter keeps weekly targets and team tasks.
 */
export function cumulativePermissions(
  previousTitle: string,
  newTitle: string,
  previousPermissions?: FeaturePermissions,
): FeaturePermissions {
  const next = presetFor(newTitle);
  const before = previousPermissions ?? presetFor(previousTitle);
  const merged: FeaturePermissions = { ...next };
  for (const key of FEATURE_KEYS) {
    if (TITLE_ONLY.includes(key)) continue;
    if (before[key]) merged[key] = true;
  }
  if (isOwnerTitle(newTitle)) {
    for (const key of FEATURE_KEYS) merged[key] = true;
  }
  return merged;
}

/** Live permissions for a staff record, including temporary Owner Rest delegation. */
export function permissionsForStaff(
  member: { jobTitle: string; permissions?: FeaturePermissions } | null,
  ownerRest = false,
): FeaturePermissions {
  if (!member) return access(...FEATURE_KEYS);
  const live = { ...presetFor(member.jobTitle), ...(member.permissions ?? {}) };
  if (isOwnerTitle(member.jobTitle)) return access(...FEATURE_KEYS);
  if (ownerRest && normalizeTitle(member.jobTitle) === "operationsdirector") {
    live.masterDirectory = true;
  }
  return live;
}

export function hasFeature(
  member: { jobTitle: string; permissions?: FeaturePermissions } | null,
  ownerRest: boolean,
  feature: FeatureKey,
): boolean {
  return permissionsForStaff(member, ownerRest)[feature];
}

/** Which weekly target card belongs to this role. */
export type WeeklyTargetKind = "farm" | "remittance" | "combined";

export function weeklyTargetKind(title: string): WeeklyTargetKind {
  if (isOwnerTitle(title) || normalizeTitle(title) === "operationsdirector") return "combined";
  if (isDriverTitle(title)) return "remittance";
  return "farm";
}

/* Promotion & salary audit ------------------------------------------------- */

export type PromotionEntry = {
  id: string;
  /** First day the new title, pay or partner status applies (YYYY-MM-DD). */
  effectiveDate: string;
  /** When the change was saved. */
  recordedAt: string;
  previousTitle: string;
  newTitle: string;
  previousSalary: number;
  newSalary: number;
  previousPartner: boolean;
  partner: boolean;
  note: string;
  updatedBy: string;
};

export type PromotionSnapshot = {
  jobTitle: string;
  monthlySalary: number;
  specialPartner?: boolean;
};

export function promotionNeeded(
  member: PromotionSnapshot,
  next: PromotionSnapshot,
): boolean {
  return (
    member.jobTitle !== next.jobTitle ||
    Math.abs(member.monthlySalary - next.monthlySalary) > 0.004 ||
    Boolean(member.specialPartner) !== Boolean(next.specialPartner)
  );
}

export function makePromotionEntry(
  member: PromotionSnapshot,
  next: PromotionSnapshot,
  options: { effectiveDate: string; note?: string; updatedBy?: string; now?: Date },
): PromotionEntry {
  return {
    id: `promotion-${(options.now ?? new Date()).getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    effectiveDate: options.effectiveDate,
    recordedAt: (options.now ?? new Date()).toISOString(),
    previousTitle: member.jobTitle,
    newTitle: next.jobTitle,
    previousSalary: member.monthlySalary,
    newSalary: next.monthlySalary,
    previousPartner: Boolean(member.specialPartner),
    partner: Boolean(next.specialPartner),
    note: options.note?.trim() ?? "",
    updatedBy: options.updatedBy ?? "Founder/Owner",
  };
}

/**
 * The salary that applies to a payroll month. A promotion effective after that
 * month leaves the earlier figure in place, so historical payroll stays intact.
 */
export function salaryForMonth(
  member: { monthlySalary: number; promotionHistory?: PromotionEntry[] },
  month: string,
): number {
  const history = member.promotionHistory ?? [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (entry.effectiveDate.slice(0, 7) > month) return entry.previousSalary;
  }
  return member.monthlySalary;
}

/** The title that applies to a payroll month, for payslip labels. */
export function titleForMonth(
  member: { jobTitle: string; promotionHistory?: PromotionEntry[] },
  month: string,
): string {
  const history = member.promotionHistory ?? [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (entry.effectiveDate.slice(0, 7) > month) return entry.previousTitle;
  }
  return member.jobTitle;
}
