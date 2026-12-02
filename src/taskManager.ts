/**
 * The universal Target & Notification Manager.
 *
 * Every farm — free or Pro — can create its own tasks with a target metric,
 * notification days, a time and a message. Tasks belong to the farm that was
 * opened (hydroponics, poultry, fish hatchery or fish grow-out), so the farm
 * only ever lists its own targets and never asks which business it means.
 *
 * A notification can fall on specific weekdays, on a recurring interval, or on
 * chosen days after a batch starts — e.g. day 7 and day 21 of a flock or pond.
 * The old built-in hydroponic and poultry schedules live in PRO_TEMPLATES so
 * they are not active for new farms; a Pro farm can import a template, which
 * copies its tasks here where they can be edited like any other.
 */

import { newId, todayIso } from "./types";

/** The farm a task belongs to; the open farm decides this, never a dropdown. */
export type TaskScope = "hydroponics" | "poultry" | "hatchery" | "grow-out";

export const TASK_SCOPE_LABELS: Record<TaskScope, { label: string; note: string }> = {
  hydroponics: {
    label: "Hydroponics",
    note: "Crop targets, planting, nutrient and harvest reminders",
  },
  poultry: { label: "Poultry", note: "Feeding, egg, health and hygiene reminders" },
  hatchery: { label: "Fish hatchery", note: "Brood stock, hatching and hatchery reminders" },
  "grow-out": { label: "Fish grow-out", note: "Pond stocking, feeding and grow-out reminders" },
};

export function isTaskScope(value: unknown): value is TaskScope {
  return value === "hydroponics" || value === "poultry" || value === "hatchery" || value === "grow-out";
}

export type TaskSchedule =
  | { mode: "weekdays"; days: number[] }
  | { mode: "interval"; intervalDays: number; startDate: string }
  /** Fixed ages of the batch/cycle, e.g. day 7 and day 21 after it started. */
  | { mode: "batch-age"; days: number[]; startDate: string };

export type FarmTask = {
  id: string;
  /** The farm this target belongs to. */
  scope: TaskScope;
  title: string;
  /** What the task is measured against, e.g. "33 boxes" or "pH 5.8–6.2". */
  targetMetric: string;
  schedule: TaskSchedule;
  /** 24-hour clock, "HH:MM". */
  time: string;
  message: string;
  active: boolean;
  createdAt: string;
  /** Changes on every edit so a stale device cannot overwrite a newer task. */
  updatedAt?: string;
  /** Set when the task was copied out of the Pro Templates library. */
  sourceTemplate?: string;
};

export const WEEKDAYS: { day: number; short: string; label: string }[] = [
  { day: 0, short: "Sun", label: "Sunday" },
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
];

function parseIso(value: string): Date | null {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function isoOf(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function describeSchedule(schedule: TaskSchedule): string {
  if (schedule.mode === "weekdays") {
    if (schedule.days.length === 0) return "No days chosen";
    if (schedule.days.length === 7) return "Every day";
    return schedule.days
      .slice()
      .sort((a, b) => a - b)
      .map((day) => WEEKDAYS.find((entry) => entry.day === day)?.short ?? String(day))
      .join(", ");
  }
  if (schedule.mode === "batch-age") {
    const days = schedule.days.slice().sort((a, b) => a - b);
    if (days.length === 0) return "No batch days chosen";
    return `Day ${days.join(", ")} after batch start`;
  }
  if (schedule.intervalDays <= 1) return "Every day";
  return `Every ${schedule.intervalDays} days`;
}

/** Whole days between two YYYY-MM-DD dates, counted on the calendar. */
function daysAfter(startIso: string, dateIso: string): number | null {
  const start = parseIso(startIso);
  const date = parseIso(dateIso);
  if (!start || !date) return null;
  return Math.floor((date.getTime() - start.getTime()) / 86_400_000);
}

/** True when a notification for this task falls on the given date. */
export function taskDueOn(task: FarmTask, dateIso: string): boolean {
  if (!task.active) return false;
  const date = parseIso(dateIso);
  if (!date) return false;
  if (task.schedule.mode === "weekdays") {
    return task.schedule.days.includes(date.getDay());
  }
  if (task.schedule.mode === "batch-age") {
    const age = daysAfter(task.schedule.startDate, dateIso);
    return age !== null && age >= 0 && task.schedule.days.includes(age);
  }
  const days = daysAfter(task.schedule.startDate, dateIso);
  if (days === null || days < 0) return false;
  const interval = Math.max(1, Math.floor(task.schedule.intervalDays));
  return days % interval === 0;
}

/** "Today", "Tomorrow" or a label for the next notification. */
export function nextDueLabel(task: FarmTask, from = todayIso()): string {
  if (!task.active) return "Paused";
  const start = parseIso(from);
  if (!start) return "—";
  for (let offset = 0; offset <= 400; offset += 1) {
    const date = new Date(start.getTime() + offset * 86_400_000);
    if (!taskDueOn(task, isoOf(date))) continue;
    if (offset === 0) return "Today";
    if (offset === 1) return "Tomorrow";
    if (task.schedule.mode === "batch-age") {
      const age = daysAfter(task.schedule.startDate, isoOf(date));
      const short = date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
      return age === null ? short : `Day ${age} · ${short}`;
    }
    return WEEKDAYS.find((entry) => entry.day === date.getDay())?.label ?? isoOf(date);
  }
  return "—";
}

export function tasksDueToday(tasks: FarmTask[], today = todayIso()): FarmTask[] {
  return tasks.filter((task) => taskDueOn(task, today));
}

/* Templates --------------------------------------------------------------- */

export type ProTemplate = {
  id: "hydroponics" | "poultry";
  name: string;
  icon: string;
  description: string;
  tasks: Omit<FarmTask, "id" | "createdAt" | "active">[];
};

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

function weekdayTask(
  scope: TaskScope,
  title: string,
  targetMetric: string,
  days: number[],
  time: string,
  message: string,
): Omit<FarmTask, "id" | "createdAt" | "active"> {
  return {
    scope,
    title,
    targetMetric,
    schedule: { mode: "weekdays", days },
    time,
    message,
  };
}

/** The schedules that used to be hard-coded in the daily task list. */
export const PRO_TEMPLATES: ProTemplate[] = [
  {
    id: "hydroponics",
    name: "Hydroponic Daily Schedule",
    icon: "🌿",
    description:
      "Planting, nutrient checks, harvest and packing reminders built for a 10-week leafy-green cycle.",
    tasks: [
      weekdayTask(
        "hydroponics",
        "Plant lettuce seed trays",
        "33 boxes / week",
        [1, 4],
        "07:00",
        "Plant this week's seed trays and log the boxes planted against the weekly target.",
      ),
      weekdayTask(
        "hydroponics",
        "Check nutrient EC and pH",
        "pH 5.8–6.2 · EC 1.2–1.8",
        EVERY_DAY,
        "07:30",
        "Test every reservoir, top up nutrients and record any reading outside the band.",
      ),
      weekdayTask(
        "hydroponics",
        "Harvest and pack orders",
        "33 boxes / week",
        [1, 4],
        "06:30",
        "Harvest, grade and pack the confirmed customer boxes before the delivery run.",
      ),
      weekdayTask(
        "hydroponics",
        "Nursery germination check",
        "≥ 90% germination",
        [2, 5],
        "09:00",
        "Inspect the nursery trays, note gaps and re-seed any cell below target.",
      ),
      weekdayTask(
        "hydroponics",
        "Clean filters and pump lines",
        "All lines clear",
        [3],
        "16:00",
        "Flush the drip lines, clean filters and confirm every pump is running.",
      ),
    ],
  },
  {
    id: "poultry",
    name: "Poultry Daily Schedule",
    icon: "🐔",
    description:
      "Feeding, egg collection, health checks and house hygiene reminders for layers and broilers.",
    tasks: [
      weekdayTask(
        "poultry",
        "Feed layers and check water",
        "2 feeds / day",
        EVERY_DAY,
        "06:30",
        "Feed the flock, check every drinker and record feed used.",
      ),
      weekdayTask(
        "poultry",
        "Collect and grade eggs",
        "Crates collected",
        EVERY_DAY,
        "08:00",
        "Collect eggs, count cracked trays and update the egg stock.",
      ),
      weekdayTask(
        "poultry",
        "Clean drinkers and bedding",
        "All houses clean",
        [1, 3, 5],
        "16:00",
        "Scrub drinkers, replace damp bedding and check ventilation.",
      ),
      weekdayTask(
        "poultry",
        "Mortality and health check",
        "0 unexplained losses",
        EVERY_DAY,
        "17:00",
        "Walk the pens, remove any dead birds and log mortality with a note.",
      ),
      weekdayTask(
        "poultry",
        "Cull and flock review",
        "Flock condition",
        [6],
        "15:00",
        "Review the week's feed conversion, bird condition and plan next week's supplies.",
      ),
    ],
  },
];

export function createTaskFromTemplate(
  template: ProTemplate,
  seed: ProTemplate["tasks"][number],
  now = new Date(),
): FarmTask {
  return {
    ...seed,
    id: newId("task"),
    active: true,
    createdAt: now.toISOString(),
    sourceTemplate: template.id,
  };
}

export function templateImported(tasks: FarmTask[], templateId: string): boolean {
  return tasks.some((task) => task.sourceTemplate === templateId);
}

/* Parsing ---------------------------------------------------------------- */

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function parseSchedule(value: unknown): TaskSchedule {
  if (typeof value !== "object" || value === null) {
    return { mode: "weekdays", days: [1, 2, 3, 4, 5] };
  }
  const raw = value as Record<string, unknown>;
  if (raw.mode === "interval") {
    return {
      mode: "interval",
      intervalDays: Math.min(365, Math.max(1, Number(raw.intervalDays) || 7)),
      startDate: text(raw.startDate) || todayIso(),
    };
  }
  if (raw.mode === "batch-age") {
    return {
      mode: "batch-age",
      days: Array.isArray(raw.days)
        ? [...new Set(raw.days.map(Number))]
            .filter((day) => Number.isInteger(day) && day >= 0 && day <= 3650)
            .sort((a, b) => a - b)
        : [],
      startDate: text(raw.startDate) || todayIso(),
    };
  }
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.map(Number))].filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    : [];
  return { mode: "weekdays", days };
}

/** Older saves named the farm "category"; map those onto the new scope. */
function parseScope(raw: Record<string, unknown>): TaskScope {
  if (isTaskScope(raw.scope)) return raw.scope;
  if (raw.category === "poultry") return "poultry";
  return "hydroponics";
}

export function parseFarmTasks(value: unknown): FarmTask[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry): FarmTask[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const raw = entry as Record<string, unknown>;
    const title = text(raw.title);
    if (!title) return [];
    const id = text(raw.id) || newId("task");
    if (seen.has(id)) return [];
    seen.add(id);
    const time = /^\d{2}:\d{2}$/.test(text(raw.time)) ? text(raw.time) : "07:00";
    return [
      {
        id,
        scope: parseScope(raw),
        title,
        targetMetric: text(raw.targetMetric),
        schedule: parseSchedule(raw.schedule),
        time,
        message: text(raw.message),
        active: raw.active !== false,
        createdAt: text(raw.createdAt) || new Date().toISOString(),
        ...(text(raw.updatedAt) ? { updatedAt: text(raw.updatedAt) } : {}),
        ...(text(raw.sourceTemplate) ? { sourceTemplate: text(raw.sourceTemplate) } : {}),
      },
    ];
  });
}
