import {
  DEFAULT_PLANTS_PER_BOX,
  round2,
  saleTotal,
  type Expense,
  type Records,
  type Sale,
  type WalletLedgerEntry,
} from "./types";

/* Targets ----------------------------------------------------------------- */

export type Milestone = {
  id: string;
  /** Week of the target year, when the payload gives a week instead of a month. */
  week?: number;
  /** Program month counted from the start date, e.g. 12 or 18. */
  month?: number;
  task: string;
};

export type YearTarget = {
  year: number;
  /** True when the figures are a projection rather than a signed-off master plan. */
  projected?: boolean;
  weeklyBoxesPlantedTarget: number;
  weeklyHarvestBoxesTarget: number;
  weeklyHarvestHeadsTarget: number;
  activeSlotsTarget: number;
  revenueTargetMin: number;
  revenueTargetMax: number;
  netProfitTarget: number;
  /** Partner job title for this phase, e.g. "Site Supervisors". */
  partnerTitle: string;
  /** Monthly pay for each operations partner, low end of the plan's band. */
  partnerPayMin: number;
  partnerPayMax: number;
  /** Bonus, profit share or equity that sits on top of the monthly pay. */
  partnerBonusNote: string;
  founderPayMin: number;
  founderPayMax: number;
  staffingPlan: string;
  milestones: Milestone[];
};

export type FarmTargets = {
  farmId: string;
  /** First day of program year 1; every week is counted from here. */
  startDate: string;
  years: YearTarget[];
};

export type TargetsState = {
  config: FarmTargets;
  /** Task ids the admin has ticked off. */
  doneTasks: string[];
  /** Milestone ids the admin has signed off. */
  doneMilestones: string[];
  /** Notification ids the admin has cleared from the bell. */
  dismissed: string[];
  /** Team task completions and co-work presence check-ins. */
  teamCheckIns: TeamCheckIn[];
};

export type TeamCheckInKind = "completed" | "present";

/** One immutable record of who completed or co-worked a scheduled team task. */
export type TeamCheckIn = {
  id: string;
  taskId: string;
  /** Program year-week the task belongs to, e.g. 2026-W47. */
  weekKey: string;
  staffId: string;
  staffName: string;
  kind: TeamCheckInKind;
  at: string;
};

/** A person cannot submit the same task twice inside half an hour. */
export const TEAM_CHECKIN_GUARD_MS = 30 * 60 * 1000;

export function checkInGuardMessage(
  checkIns: TeamCheckIn[],
  taskId: string,
  staffId: string,
  now = new Date(),
): string | null {
  const threshold = now.getTime() - TEAM_CHECKIN_GUARD_MS;
  const recent = checkIns.filter(
    (entry) => entry.taskId === taskId && new Date(entry.at).getTime() >= threshold,
  );
  if (recent.some((entry) => entry.staffId === staffId)) {
    return "You already checked in for this task in the last 30 minutes.";
  }
  if (recent.some((entry) => entry.kind === "completed")) {
    return "This task was already completed in the last 30 minutes — no double counting.";
  }
  return null;
}

export function latestCheckIn(checkIns: TeamCheckIn[], taskId: string): TeamCheckIn | null {
  const matches = checkIns
    .filter((entry) => entry.taskId === taskId)
    .sort((a, b) => b.at.localeCompare(a.at));
  return matches[0] ?? null;
}

/** The master plan supplied by the farm, kept as the default configuration. */
export function defaultTargetsConfig(startDate = `${new Date().getFullYear()}-01-01`): FarmTargets {
  return {
    farmId: "harbe_farms_takoradi",
    startDate,
    years: [
      {
        year: 1,
        weeklyBoxesPlantedTarget: 33,
        weeklyHarvestBoxesTarget: 33,
        weeklyHarvestHeadsTarget: 132,
        activeSlotsTarget: 330,
        revenueTargetMin: 55000,
        revenueTargetMax: 65000,
        netProfitTarget: 12000,
        partnerTitle: "Lead Operations Partners",
        partnerPayMin: 400,
        partnerPayMax: 660,
        partnerBonusNote: "50% profit share moves the GH₵ 400 floor to GH₵ 660 at steady state",
        founderPayMin: 0,
        founderPayMax: 0,
        staffingPlan: "Founder + 2 relative partners (lean 3-person team)",
        milestones: [
          { id: "y1-slots", week: 10, task: "Build initial 150 slots" },
          { id: "y1-partner-floor", month: 6, task: "Partner pay rises from the GH₵ 400 floor to GH₵ 660/month each as profit share starts" },
          { id: "y1-tricycle", month: 12, task: "Acquire Aboboyaa Cargo Tricycle #1 from reserve" },
          { id: "y1-pay-check", month: 12, task: "Confirm founder pay is still GH₵ 0/month and 100% of surplus is funding the protector troughs" },
        ],
      },
      {
        year: 2,
        weeklyBoxesPlantedTarget: 150,
        weeklyHarvestBoxesTarget: 150,
        weeklyHarvestHeadsTarget: 600,
        activeSlotsTarget: 660,
        revenueTargetMin: 180000,
        revenueTargetMax: 240000,
        netProfitTarget: 65000,
        partnerTitle: "Site Team Leads",
        partnerPayMin: 1000,
        partnerPayMax: 1660,
        partnerBonusNote: "GH₵ 0.50/box bonus + GH₵ 1,000/month Aboboyaa share each",
        founderPayMin: 1400,
        founderPayMax: 3000,
        staffingPlan: "Add 2 junior farmhands (GH₵ 700–850/month) + 1 tricycle rider",
        milestones: [
          { id: "y2-troughs", month: 15, task: "Complete all 157 box protector troughs" },
          { id: "y2-pay-step-1", month: 15, task: "Switch founder pay to GH₵ 660/month and partners to GH₵ 1,000 base + GH₵ 0.50/box + GH₵ 1,000 Aboboyaa share each" },
          { id: "y2-drums", month: 18, task: "Deploy Wave 2 tomato & pepper HDPE drums" },
          { id: "y2-pay-step-2", month: 19, task: "Raise founder pay to GH₵ 1,400/month as the vertical racks come online" },
          { id: "y2-hires", month: 20, task: "Recruit 2 junior farmhands (GH₵ 700–850/month) and 1 Aboboyaa rider" },
          { id: "y2-pay-step-3", month: 24, task: "Move founder pay to GH₵ 3,000/month at 120 boxes/week and formalise the partner box bonus" },
        ],
      },
      {
        year: 3,
        projected: true,
        weeklyBoxesPlantedTarget: 200,
        weeklyHarvestBoxesTarget: 200,
        weeklyHarvestHeadsTarget: 800,
        activeSlotsTarget: 990,
        revenueTargetMin: 300000,
        revenueTargetMax: 360000,
        netProfitTarget: 100000,
        partnerTitle: "Site Supervisors",
        partnerPayMin: 1800,
        partnerPayMax: 2200,
        partnerBonusNote: "Quarterly harvest quality bonus",
        founderPayMin: 6500,
        founderPayMax: 8000,
        staffingPlan: "4–6 farm workers + 1 packing & hygiene officer",
        milestones: [
          { id: "y3-partner-promotion", month: 25, task: "Promote both partners to Site Supervisors at GH₵ 1,800–2,200/month each + quarterly quality bonus" },
          { id: "y3-founder-pay", month: 25, task: "Set founder pay to GH₵ 6,500–8,000/month against a GH₵ 19,000+ monthly surplus" },
          { id: "y3-hires", month: 26, task: "Hire 4–6 general farm workers and 1 packing & hygiene officer" },
          { id: "y3-tricycle-2", month: 27, task: "Commission Aboboyaa Cargo Tricycle #2 from reserve" },
          { id: "y3-branch-staff", month: 30, task: "Staff Accra/Kumasi branches: one site supervisor + one commission-based B2B sales officer each" },
          { id: "y3-troughs", month: 33, task: "Expand protector troughs to 990 active slots" },
        ],
      },
      {
        year: 4,
        projected: true,
        weeklyBoxesPlantedTarget: 280,
        weeklyHarvestBoxesTarget: 280,
        weeklyHarvestHeadsTarget: 1120,
        activeSlotsTarget: 1320,
        revenueTargetMin: 420000,
        revenueTargetMax: 500000,
        netProfitTarget: 150000,
        partnerTitle: "Department Managers",
        partnerPayMin: 2500,
        partnerPayMax: 3200,
        partnerBonusNote: "2% annual net profit share each, paid every December",
        founderPayMin: 6500,
        founderPayMax: 8000,
        staffingPlan: "Add B2B sales officer, greenhouse agronomist and 8–10 farmhands",
        milestones: [
          { id: "y4-partner-promotion", month: 37, task: "Promote both partners to Department Managers at GH₵ 2,500–3,200/month each + 2% annual net profit share" },
          { id: "y4-hires", month: 37, task: "Add a B2B sales officer, a greenhouse agronomist and 8–10 farmhands" },
          { id: "y4-nutrient-station", month: 39, task: "Install 5,000L nutrient mixing and dosing station" },
          { id: "y4-drums-3", month: 45, task: "Deploy Wave 3 tomato & pepper HDPE drums (150 units)" },
          { id: "y4-profit-share", month: 48, task: "Pay the 2% annual net profit share to both Department Managers" },
        ],
      },
      {
        year: 5,
        projected: true,
        weeklyBoxesPlantedTarget: 360,
        weeklyHarvestBoxesTarget: 360,
        weeklyHarvestHeadsTarget: 1440,
        activeSlotsTarget: 1650,
        revenueTargetMin: 560000,
        revenueTargetMax: 660000,
        netProfitTarget: 210000,
        partnerTitle: "Operations Directors",
        partnerPayMin: 3500,
        partnerPayMax: 5000,
        partnerBonusNote: "5% vested non-voting equity each (10% combined)",
        founderPayMin: 15000,
        founderPayMax: 20000,
        staffingPlan: "Full corporate team, 18–25 staff",
        milestones: [
          { id: "y5-directors", month: 49, task: "Promote both partners to Operations Directors at GH₵ 3,500–5,000/month each + 5% vested non-voting equity each" },
          { id: "y5-founder-pay", month: 49, task: "Set founder pay to GH₵ 15,000–20,000+/month once net monthly surplus passes GH₵ 54,000" },
          { id: "y5-corporate-team", month: 50, task: "Scale to the 18–25 person corporate team (drivers, sorters, trainers, accounts clerks)" },
          { id: "y5-third-branch", month: 51, task: "Open third sales branch with dedicated packhouse" },
          { id: "y5-solar", month: 57, task: "Install solar backup for pumps and cold storage" },
        ],
      },
      {
        year: 6,
        projected: true,
        weeklyBoxesPlantedTarget: 450,
        weeklyHarvestBoxesTarget: 450,
        weeklyHarvestHeadsTarget: 1800,
        activeSlotsTarget: 1980,
        revenueTargetMin: 720000,
        revenueTargetMax: 850000,
        netProfitTarget: 280000,
        partnerTitle: "Operations Directors",
        partnerPayMin: 3500,
        partnerPayMax: 5000,
        partnerBonusNote: "5% vested non-voting equity each (10% combined)",
        founderPayMin: 15000,
        founderPayMax: 20000,
        staffingPlan: "Full corporate team, 18–25 staff",
        milestones: [
          { id: "y6-pay-review", month: 61, task: "Year 6 pay review: partners GH₵ 3,500–5,000 + 10% combined equity, founder GH₵ 15,000–20,000+, 18–25 staff" },
          { id: "y6-full-slots", month: 63, task: "Reach 1,980 active slots across all branches" },
          { id: "y6-automation", month: 69, task: "Commission packhouse automation and delivery fleet #3" },
        ],
      },
    ],
  };
}

/** The single flat caps older saves carried, before the six-year pay ladder. */
const LEGACY_PAY: Record<number, { partner: number; founder: number }> = {
  1: { partner: 660, founder: 0 },
  2: { partner: 1000, founder: 1400 },
  3: { partner: 1300, founder: 2200 },
  4: { partner: 1500, founder: 2800 },
  5: { partner: 1700, founder: 3400 },
  6: { partner: 2000, founder: 4000 },
};

export function defaultTargetsState(): TargetsState {
  return {
    config: defaultTargetsConfig(),
    doneTasks: [],
    doneMilestones: [],
    dismissed: [],
    teamCheckIns: [],
  };
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Accepts the farm's snake_case payload and returns the internal configuration. */
export function parseTargetsPayload(value: unknown, fallbackStart: string): FarmTargets {
  if (typeof value !== "object" || value === null) {
    throw new Error("Targets must be a JSON object.");
  }
  const raw = value as Record<string, unknown>;
  const yearly = Array.isArray(raw.yearly_targets) ? raw.yearly_targets : [];
  if (yearly.length === 0) throw new Error("Add at least one entry under yearly_targets.");

  const years: YearTarget[] = yearly.map((entry, index) => {
    if (typeof entry !== "object" || entry === null) {
      throw new Error(`Yearly target ${index + 1} is not an object.`);
    }
    const year = entry as Record<string, unknown>;
    const milestones = Array.isArray(year.milestones)
      ? year.milestones.flatMap((item, milestoneIndex): Milestone[] => {
          if (typeof item !== "object" || item === null) return [];
          const milestone = item as Record<string, unknown>;
          const task = toText(milestone.task);
          if (!task) return [];
          const week = Math.floor(toNumber(milestone.week, 0));
          const month = Math.floor(toNumber(milestone.month, 0));
          return [
            {
              id: `${index + 1}-${milestoneIndex + 1}-${task.slice(0, 18).replace(/\W+/g, "-")}`,
              task,
              ...(week > 0 ? { week } : {}),
              ...(month > 0 ? { month } : {}),
            },
          ];
        })
      : [];
    return {
      year: Math.max(1, Math.floor(toNumber(year.year, index + 1))),
      ...(year.projected === true ? { projected: true } : {}),
      weeklyBoxesPlantedTarget: Math.max(0, toNumber(year.weekly_boxes_planted_target, 0)),
      weeklyHarvestBoxesTarget: Math.max(0, toNumber(year.weekly_harvest_boxes_target, 0)),
      weeklyHarvestHeadsTarget: Math.max(0, toNumber(year.weekly_harvest_heads_target, 0)),
      activeSlotsTarget: Math.max(0, toNumber(year.active_slots_target, 0)),
      revenueTargetMin: Math.max(0, toNumber(year.revenue_target_min_ghc, 0)),
      revenueTargetMax: Math.max(0, toNumber(year.revenue_target_max_ghc, 0)),
      netProfitTarget: Math.max(0, toNumber(year.net_profit_target_ghc, 0)),
      partnerTitle: toText(year.partner_title),
      partnerPayMin: Math.max(
        0,
        toNumber(year.partner_pay_min_ghc, toNumber(year.partner_pay_cap_ghc, 0)),
      ),
      partnerPayMax: Math.max(
        0,
        toNumber(year.partner_pay_max_ghc, toNumber(year.partner_pay_cap_ghc, 0)),
      ),
      partnerBonusNote: toText(year.partner_bonus_note),
      founderPayMin: Math.max(
        0,
        toNumber(year.founder_pay_min_ghc, toNumber(year.founder_pay_target_ghc, 0)),
      ),
      founderPayMax: Math.max(
        0,
        toNumber(year.founder_pay_max_ghc, toNumber(year.founder_pay_target_ghc, 0)),
      ),
      staffingPlan: toText(year.staffing_plan),
      milestones,
    };
  });

  return {
    farmId: toText(raw.farm_id) || "harbe_farms_takoradi",
    startDate: toText(raw.start_date) || fallbackStart,
    years: years.sort((a, b) => a.year - b.year),
  };
}

/** Reads the internal camelCase configuration saved in this browser. */
export function parseStoredTargetsConfig(value: unknown, fallback: FarmTargets): FarmTargets {
  if (typeof value !== "object" || value === null) return fallback;
  const raw = value as Record<string, unknown>;
  if (Array.isArray(raw.yearly_targets)) {
    try {
      return parseTargetsPayload(raw, fallback.startDate);
    } catch {
      return fallback;
    }
  }
  if (!Array.isArray(raw.years)) return fallback;
  const years: YearTarget[] = raw.years.flatMap((entry): YearTarget[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const year = entry as Record<string, unknown>;
    const milestones = Array.isArray(year.milestones)
      ? year.milestones.flatMap((item): Milestone[] => {
          if (typeof item !== "object" || item === null) return [];
          const milestone = item as Record<string, unknown>;
          const task = toText(milestone.task);
          if (!task) return [];
          const week = Math.floor(toNumber(milestone.week, 0));
          const month = Math.floor(toNumber(milestone.month, 0));
          return [
            {
              id: toText(milestone.id) || `milestone-${Math.random().toString(36).slice(2, 8)}`,
              task,
              ...(week > 0 ? { week } : {}),
              ...(month > 0 ? { month } : {}),
            },
          ];
        })
      : [];
    return [
      {
        year: Math.max(1, Math.floor(toNumber(year.year, 1))),
        ...(year.projected === true ? { projected: true } : {}),
        weeklyBoxesPlantedTarget: Math.max(0, toNumber(year.weeklyBoxesPlantedTarget, 0)),
        weeklyHarvestBoxesTarget: Math.max(0, toNumber(year.weeklyHarvestBoxesTarget, 0)),
        weeklyHarvestHeadsTarget: Math.max(0, toNumber(year.weeklyHarvestHeadsTarget, 0)),
        activeSlotsTarget: Math.max(0, toNumber(year.activeSlotsTarget, 0)),
        revenueTargetMin: Math.max(0, toNumber(year.revenueTargetMin, 0)),
        revenueTargetMax: Math.max(0, toNumber(year.revenueTargetMax, 0)),
        netProfitTarget: Math.max(0, toNumber(year.netProfitTarget, 0)),
        partnerTitle: toText(year.partnerTitle),
        partnerPayMin: Math.max(0, toNumber(year.partnerPayMin, toNumber(year.partnerPayCap, 0))),
        partnerPayMax: Math.max(0, toNumber(year.partnerPayMax, toNumber(year.partnerPayCap, 0))),
        partnerBonusNote: toText(year.partnerBonusNote),
        founderPayMin: Math.max(0, toNumber(year.founderPayMin, toNumber(year.founderPayTarget, 0))),
        founderPayMax: Math.max(0, toNumber(year.founderPayMax, toNumber(year.founderPayTarget, 0))),
        staffingPlan: toText(year.staffingPlan),
        milestones,
      },
    ];
  });
  if (years.length === 0) return fallback;

  // Older saves only carried the first years of the master plan. Top them up so the
  // six-year plan stays visible, but leave genuinely custom plans untouched.
  const master = defaultTargetsConfig(fallback.startDate);
  const isMasterPrefix = years.every((entry) =>
    master.years.some(
      (candidate) =>
        candidate.year === entry.year &&
        candidate.weeklyBoxesPlantedTarget === entry.weeklyBoxesPlantedTarget &&
        candidate.weeklyHarvestBoxesTarget === entry.weeklyHarvestBoxesTarget,
    ),
  );
  let merged = isMasterPrefix
    ? [
        ...years,
        ...master.years.filter((entry) => !years.some((year) => year.year === entry.year)),
      ]
    : years;

  // Saves written before the pay ladder was modelled carried one flat cap per
  // year. Refresh those payroll fields and add the pay/staffing milestones that
  // were missing, without touching a plan the admin has already edited by hand.
  merged = merged.map((entry) => {
    const legacy = LEGACY_PAY[entry.year];
    const planned = master.years.find((candidate) => candidate.year === entry.year);
    if (!legacy || !planned) return entry;
    if (
      entry.partnerPayMin !== legacy.partner ||
      entry.partnerPayMax !== legacy.partner ||
      entry.founderPayMin !== legacy.founder ||
      entry.founderPayMax !== legacy.founder
    ) {
      return entry;
    }
    const known = new Set(entry.milestones.map((milestone) => milestone.task));
    return {
      ...entry,
      partnerTitle: planned.partnerTitle,
      partnerPayMin: planned.partnerPayMin,
      partnerPayMax: planned.partnerPayMax,
      partnerBonusNote: planned.partnerBonusNote,
      founderPayMin: planned.founderPayMin,
      founderPayMax: planned.founderPayMax,
      staffingPlan: planned.staffingPlan,
      milestones: [
        ...entry.milestones,
        ...planned.milestones.filter((milestone) => !known.has(milestone.task)),
      ],
    };
  });

  return {
    farmId: toText(raw.farmId) || fallback.farmId,
    startDate: toText(raw.startDate) || fallback.startDate,
    years: merged.sort((a, b) => a.year - b.year),
  };
}

/** The configuration in the farm's own payload shape, for the admin JSON editor. */
export function targetsPayload(config: FarmTargets) {
  return {
    farm_id: config.farmId,
    start_date: config.startDate,
    yearly_targets: config.years.map((year) => ({
      year: year.year,
      ...(year.projected ? { projected: true } : {}),
      weekly_boxes_planted_target: year.weeklyBoxesPlantedTarget,
      weekly_harvest_boxes_target: year.weeklyHarvestBoxesTarget,
      weekly_harvest_heads_target: year.weeklyHarvestHeadsTarget,
      active_slots_target: year.activeSlotsTarget,
      revenue_target_min_ghc: year.revenueTargetMin,
      revenue_target_max_ghc: year.revenueTargetMax,
      net_profit_target_ghc: year.netProfitTarget,
      partner_title: year.partnerTitle,
      partner_pay_min_ghc: year.partnerPayMin,
      partner_pay_max_ghc: year.partnerPayMax,
      partner_bonus_note: year.partnerBonusNote,
      founder_pay_min_ghc: year.founderPayMin,
      founder_pay_max_ghc: year.founderPayMax,
      staffing_plan: year.staffingPlan,
      milestones: year.milestones.map((milestone) => ({
        ...(milestone.week ? { week: milestone.week } : {}),
        ...(milestone.month ? { month: milestone.month } : {}),
        task: milestone.task,
      })),
    })),
  };
}

/* Program calendar --------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;
export const PROGRAM_WEEKS = 52;

export function parseIsoDate(value: string): Date | null {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

/** Week 1..52 of a program year, counted in 7-day steps from the start date. */
export function programPosition(
  dateIso: string,
  startDate: string,
): { year: number; week: number; weekIndex: number } | null {
  const date = parseIsoDate(dateIso);
  const start = parseIsoDate(startDate);
  if (!date || !start) return null;
  const days = Math.floor((date.getTime() - start.getTime()) / DAY_MS);
  if (days < 0) return null;
  const zeroWeek = Math.floor(days / 7);
  return {
    year: Math.floor(zeroWeek / PROGRAM_WEEKS) + 1,
    week: (zeroWeek % PROGRAM_WEEKS) + 1,
    weekIndex: zeroWeek + 1,
  };
}

/** Today's position in the program, used as the default simulation week. */
export function currentProgramPosition(startDate: string, yearIndex: number) {
  const position = programPosition(new Date().toISOString().slice(0, 10), startDate);
  if (!position) return { yearIndex: 1, week: 1 };
  if (position.year === yearIndex) return { yearIndex, week: position.week };
  if (position.year < yearIndex) return { yearIndex, week: 1 };
  return { yearIndex, week: PROGRAM_WEEKS };
}

/** Program week number for a milestone, so triggers work across both years. */
export function milestoneWeek(milestone: Milestone, yearNumber: number): number {
  if (milestone.month && milestone.month > 0) {
    return Math.round((milestone.month - 1) * 4.345) + 1;
  }
  return (yearNumber - 1) * PROGRAM_WEEKS + Math.max(1, milestone.week ?? 1);
}

export function programMonthLabel(week: number): string {
  return `Month ${Math.max(1, Math.ceil(week / 4.345))}`;
}

/* Weekly actuals ---------------------------------------------------------- */

export type WeekPoint = {
  week: number;
  planted: number;
  harvestBoxes: number;
  harvestHeads: number;
  revenue: number;
  expenses: number;
};

export function buildWeeklySeries(
  records: Records,
  sales: Sale[],
  expenses: Expense[],
  startDate: string,
  yearIndex: number,
): WeekPoint[] {
  const points: WeekPoint[] = Array.from({ length: PROGRAM_WEEKS }, (_, index) => ({
    week: index + 1,
    planted: 0,
    harvestBoxes: 0,
    harvestHeads: 0,
    revenue: 0,
    expenses: 0,
  }));

  for (const record of Object.values(records)) {
    for (const entry of record.plantingEntries) {
      const position = programPosition(entry.datePlanted, startDate);
      if (!position || position.year !== yearIndex) continue;
      const point = points[position.week - 1];
      point.planted = round2(point.planted + entry.boxesPlanted);
    }
  }
  for (const sale of sales) {
    const position = programPosition(sale.dateSold, startDate);
    if (!position || position.year !== yearIndex) continue;
    const point = points[position.week - 1];
    point.harvestBoxes = round2(point.harvestBoxes + sale.quantity);
    point.harvestHeads = round2(point.harvestHeads + sale.quantity * DEFAULT_PLANTS_PER_BOX);
    point.revenue = round2(point.revenue + saleTotal(sale));
  }
  for (const expense of expenses) {
    const position = programPosition(expense.datePurchased, startDate);
    if (!position || position.year !== yearIndex) continue;
    const point = points[position.week - 1];
    point.expenses = round2(point.expenses + expense.amount);
  }
  return points;
}

/* Status, variance & tasks ------------------------------------------------ */

export type TargetStatus = "on-track" | "warning" | "critical" | "none";

/** 🟢 ≥95% · 🟡 80–94% · 🔴 <80%. */
export function statusFor(actual: number, target: number): TargetStatus {
  if (target <= 0) return "none";
  const ratio = actual / target;
  if (ratio >= 0.95) return "on-track";
  if (ratio >= 0.8) return "warning";
  return "critical";
}

export function attainment(actual: number, target: number): number | null {
  if (target <= 0) return null;
  return round2((actual / target) * 100);
}

export type TargetSnapshot = {
  week: number;
  yearIndex: number;
  planted: number;
  harvestBoxes: number;
  harvestHeads: number;
  plantingTarget: number;
  harvestTarget: number;
  headsTarget: number;
  plantingStatus: TargetStatus;
  harvestStatus: TargetStatus;
  plantingLagTwoWeeks: boolean;
  weekPlanted: number;
  weekHarvest: number;
  pipelinePlanted: number;
  pipelineHarvest: number;
  revenueYtd: number;
  revenueExpectedMin: number;
  revenueExpectedMax: number;
  revenueStatus: TargetStatus;
  expensesYtd: number;
  netProfitYtd: number;
  netProfitExpected: number;
  profitStatus: TargetStatus;
  activeSlots: number;
  slotsStatus: TargetStatus;
  reserveBalance: number;
  reserveFloor: number;
  reserveGap: number;
  revenueAchieved: number;
  netProfitAchieved: number;
};

export function computeSnapshot(args: {
  target: YearTarget;
  yearIndex: number;
  week: number;
  series: WeekPoint[];
  activeSlots: number;
  completedSales: number;
  ledger: WalletLedgerEntry[];
  simFactor?: number;
}): TargetSnapshot {
  const { target, yearIndex, series, activeSlots, completedSales, ledger } = args;
  const week = Math.min(PROGRAM_WEEKS, Math.max(1, args.week));
  const factor = 1 + (args.simFactor ?? 0) / 100;

  let planted = 0;
  let harvestBoxes = 0;
  let revenueYtd = 0;
  let expensesYtd = 0;
  for (const point of series) {
    if (point.week > week) break;
    planted += point.planted;
    harvestBoxes += point.harvestBoxes;
    revenueYtd += point.revenue;
    expensesYtd += point.expenses;
  }
  planted = round2(planted * factor);
  harvestBoxes = round2(harvestBoxes * factor);
  revenueYtd = round2(revenueYtd * factor);
  const harvestHeads = round2(harvestBoxes * DEFAULT_PLANTS_PER_BOX);

  const currentWeek = series[week - 1];
  const weekPlanted = round2((currentWeek?.planted ?? 0) * factor);
  const weekHarvest = round2((currentWeek?.harvestBoxes ?? 0) * factor);

  const lagWeek = (value: number) => {
    if (target.weeklyBoxesPlantedTarget <= 0) return false;
    return (
      (target.weeklyBoxesPlantedTarget - value) / target.weeklyBoxesPlantedTarget > 0.15
    );
  };
  const previousWeek = series[week - 2];
  const plantingLagTwoWeeks =
    week >= 2 &&
    lagWeek(weekPlanted) &&
    lagWeek(round2((previousWeek?.planted ?? 0) * factor));

  const revenueExpectedMin = round2(target.revenueTargetMin * (week / PROGRAM_WEEKS));
  const revenueExpectedMax = round2(target.revenueTargetMax * (week / PROGRAM_WEEKS));
  const netProfitExpected = round2(target.netProfitTarget * (week / PROGRAM_WEEKS));
  const netProfitYtd = round2(revenueYtd - expensesYtd);

  const reserveBalance = ledger.find((wallet) => wallet.id === "reserve")?.balance ?? 0;
  const reserveFloor = round2(completedSales * 0.3333);

  return {
    week,
    yearIndex,
    planted,
    harvestBoxes,
    harvestHeads,
    plantingTarget: target.weeklyBoxesPlantedTarget,
    harvestTarget: target.weeklyHarvestBoxesTarget,
    headsTarget: target.weeklyHarvestHeadsTarget,
    plantingStatus: statusFor(weekPlanted, target.weeklyBoxesPlantedTarget),
    harvestStatus: statusFor(weekHarvest, target.weeklyHarvestBoxesTarget),
    plantingLagTwoWeeks,
    weekPlanted,
    weekHarvest,
    pipelinePlanted:
      week > 10 ? round2((series[week - 11]?.planted ?? 0) * factor) : 0,
    pipelineHarvest: weekHarvest,
    revenueYtd,
    revenueExpectedMin,
    revenueExpectedMax,
    revenueStatus: statusFor(revenueYtd, revenueExpectedMin),
    expensesYtd: round2(expensesYtd),
    netProfitYtd,
    netProfitExpected,
    profitStatus: statusFor(netProfitYtd, netProfitExpected),
    activeSlots,
    slotsStatus: statusFor(activeSlots, target.activeSlotsTarget),
    reserveBalance,
    reserveFloor,
    reserveGap: round2(Math.max(0, reserveFloor - reserveBalance)),
    revenueAchieved: revenueExpectedMin > 0 ? round2((revenueYtd / target.revenueTargetMin) * 100) : 0,
    netProfitAchieved:
      target.netProfitTarget > 0 ? round2((netProfitYtd / target.netProfitTarget) * 100) : 0,
  };
}

export type AdminTask = {
  id: string;
  title: string;
  detail: string;
  kind: "recurring" | "milestone" | "variance";
  severity: "info" | "warning" | "critical";
  /** Program week the task fires. */
  triggerWeek: number;
  yearIndex: number;
  milestoneId?: string;
};

/** Builds the automated To-Do list for the selected year and week. */
export function buildTasks(args: {
  target: YearTarget;
  yearIndex: number;
  snapshot: TargetSnapshot;
  reserveBalance: number;
  doneMilestones: string[];
}): AdminTask[] {
  const { target, yearIndex, snapshot, reserveBalance, doneMilestones } = args;
  const tasks: AdminTask[] = [];
  const offset = (yearIndex - 1) * PROGRAM_WEEKS;
  const week = snapshot.week;
  const currentProgramWeek = offset + week;

  // A. Time & milestone triggers ------------------------------------------
  tasks.push({
    id: `planting-reminder:${yearIndex}:${week}`,
    title: `Plant ${target.weeklyBoxesPlantedTarget} boxes of lettuce seeds this week`,
    detail: `Keeps the 10-week harvest cycle fed. Week ${week} planting is at ${snapshot.plantingTarget > 0 ? Math.round((snapshot.weekPlanted / snapshot.plantingTarget) * 100) : 0}% of target.`,
    kind: "recurring",
    severity: snapshot.plantingStatus === "critical" ? "critical" : "info",
    triggerWeek: currentProgramWeek,
    yearIndex,
  });

  for (const milestone of target.milestones) {
    if (doneMilestones.includes(milestone.id)) continue;
    const fires = milestoneWeek(milestone, target.year);
    if (fires > currentProgramWeek) continue;

    if (milestone.month === 12 && /tricycle/i.test(milestone.task)) {
      tasks.push({
        id: `milestone:${milestone.id}`,
        title: "Verify GH₵ 11,160 reserve balance and initiate purchase of Aboboyaa Cargo Tricycle #1",
        detail: `Month 12 CapEx milestone. Reserve currently holds GH₵ ${reserveBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`,
        kind: "milestone",
        severity: reserveBalance >= 11160 ? "warning" : "critical",
        triggerWeek: fires,
        yearIndex,
        milestoneId: milestone.id,
      });
      continue;
    }

    tasks.push({
      id: `milestone:${milestone.id}`,
      title: milestone.task,
      detail:
        milestone.month != null
          ? `Milestone for program month ${milestone.month}. Sign off once the work is complete.`
          : `Milestone for week ${milestone.week} of year ${target.year}.`,
      kind: "milestone",
      severity: milestone.month != null && fires < currentProgramWeek ? "warning" : "info",
      triggerWeek: fires,
      yearIndex,
      milestoneId: milestone.id,
    });
  }

  if (yearIndex === 2) {
    const waveWeek = milestoneWeek({ id: "wave", month: 18, task: "" }, 2) - 2;
    if (currentProgramWeek >= waveWeek) {
      tasks.push({
        id: `crop-wave:${yearIndex}`,
        title: "Prepare 100 HDPE drums (60–80L) for tomato/bell pepper transplanting",
        detail: "Year 2 crop wave: stage drums, growing media and seedlings two weeks before the wave-2 deployment milestone.",
        kind: "recurring",
        severity: "warning",
        triggerWeek: waveWeek,
        yearIndex,
      });
    }
  }

  // B. Variance-based triggers --------------------------------------------
  if (snapshot.plantingLagTwoWeeks) {
    tasks.push({
      id: `variance:planting-lag:${yearIndex}:${week}`,
      title: "Inspect nursery germination rates and nutrient batching for bottlenecks",
      detail: "Planting lag has been above 15% for two consecutive weeks — nursery or nutrient batching is holding the cycle back.",
      kind: "variance",
      severity: "critical",
      triggerWeek: currentProgramWeek,
      yearIndex,
    });
  }

  if (snapshot.reserveGap > 0) {
    tasks.push({
      id: `variance:reserve:${yearIndex}:${week}`,
      title: "Review operational expenditure — reserve has fallen below the 33.3% ringfence",
      detail: `The reserve wallet holds GH₵ ${snapshot.reserveBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} against a GH₵ ${snapshot.reserveFloor.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} floor.`,
      kind: "variance",
      severity: "warning",
      triggerWeek: currentProgramWeek,
      yearIndex,
    });
  }

  return tasks;
}

export function openTaskCount(tasks: AdminTask[], doneTasks: string[]): number {
  return tasks.filter((task) => !doneTasks.includes(task.id)).length;
}
