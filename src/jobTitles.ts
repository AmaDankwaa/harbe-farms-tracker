/**
 * Job titles and monthly pay from the farm six-year master plan.
 *
 * Some roles are paid from a pool or on commission rather than a fixed monthly
 * salary, so they carry a note instead of a band.
 */
export type JobTitle = {
  title: string;
  /** Monthly salary for one person, low end of the plan's band. */
  min?: number;
  max?: number;
  /** How the plan describes the pay when there is no fixed monthly figure. */
  note: string;
};

export const JOB_TITLES: JobTitle[] = [
  {
    title: "Founder/Owner",
    note: "Company owner — full financials, master customer directory and every feature switch.",
  },
  {
    title: "Lead Operations Partner",
    min: 400,
    max: 660,
    note: "Year 1 role — 50% profit share lifts the GH₵ 400 floor to GH₵ 660.",
  },
  {
    title: "Site Team Lead",
    min: 1000,
    max: 1660,
    note: "GH₵ 1,000 base cap + GH₵ 0.50/box bonus + GH₵ 1,000/month Aboboyaa share.",
  },
  {
    title: "Site Supervisor",
    min: 1800,
    max: 2200,
    note: "Plus a quarterly harvest quality bonus.",
  },
  {
    title: "Department Manager",
    min: 2500,
    max: 3200,
    note: "Plus a 2% annual net profit share each December.",
  },
  {
    title: "Operations Director",
    min: 3500,
    max: 5000,
    note: "Plus 5% vested non-voting equity each.",
  },
  {
    title: "Greenhouse Agronomist",
    min: 2500,
    max: 3500,
    note: "Specialist grade from Year 4.",
  },
  {
    title: "Packing & Hygiene Officer",
    min: 1000,
    max: 1400,
    note: "Post-harvest washing, packing and quality control.",
  },
  {
    title: "General Farm Worker",
    min: 800,
    max: 1200,
    note: "Year 3 band is GH₵ 800–1,000; Year 4 rises to GH₵ 900–1,200.",
  },
  {
    title: "Junior Farmhand",
    min: 700,
    max: 850,
    note: "Year 2 casual role — box washing, bladder prep and transplanting.",
  },
  {
    title: "B2B Sales & Account Officer",
    note: "Base salary + MoMo-verified commission per paid box.",
  },
  {
    title: "Branch Site Supervisor",
    note: "Fixed branch salary, set within the branch operating budget.",
  },
  {
    title: "Branch B2B Sales Officer",
    note: "Base pay + MoMo-verified commission per box sold.",
  },
  {
    title: "Sales & Accounts",
    note: "Order intake and expense submissions; full financials stay with the owner.",
  },
  {
    title: "Trainer",
    note: "Onboarding and training logs, plus weekly farm counts.",
  },
  {
    title: "Sorter",
    note: "Grading, sorting and packaging logs, plus weekly farm counts.",
  },
  {
    title: "Driver",
    note: "Paid by commission deducted before the daily Aboboyaa remittance; no company salary.",
  },
  {
    title: "Aboboyaa Rider / Logistics Driver",
    note: "Paid from the Aboboyaa haulage pool, which nets GH₵ 3,000/month.",
  },
  {
    title: "Corporate Support Staff",
    note: "Corporate payroll grade from Years 5–6 (drivers, sorters, trainers, accounts).",
  },
];

export function jobTitleInfo(title: string): JobTitle | undefined {
  return JOB_TITLES.find((job) => job.title === title);
}
