import { useMemo, useState, type FormEvent } from "react";
import {
  MAX_SPECIAL_PARTNERS,
  alreadyPaid,
  assetLedger,
  formatCurrency,
  formatMonth,
  formatPlantedDate,
  monthKey,
  todayIso,
  nextStaffId,
  payrollAmount,
  percentOf,
  round2,
  salaryApproved,
  salaryPayable,
  type AnnualBonus,
  type Branch,
  type Expense,
  type FarmProfile,
  type Payslip,
  type RevenueAsset,
  type Staff,
  type WalletLedgerEntry,
} from "../types";
import { downloadPayslipPdf } from "../payslipPdf";
import { JOB_TITLES, jobTitleInfo } from "../jobTitles";
import {
  FEATURES,
  FEATURE_GROUPS,
  cumulativePermissions,
  defaultPermissionsForTitle,
  isDriverTitle,
  onCompanyPayroll,
  salaryForMonth,
  type FeaturePermissions,
} from "../permissions";
import type { AccountSummary } from "../auth";
import type { StaffInvite } from "../invites";
import type { PayrollSheetData } from "../payrollSheet";
import AccessManager from "./AccessManager";
import StaffInvites from "./StaffInvites";
import NumberInput from "./NumberInput";
import PayrollSheetModal from "./PayrollSheetModal";

type StaffInput = {
  name: string;
  jobTitle: string;
  /** Agreed monthly pay in cedis for this person. */
  monthlySalary: number;
  branchId: string;
  /** Exact feature switches the owner reviewed before saving. */
  permissions: FeaturePermissions;
  /** First day a promotion or new pay rate applies. */
  effectiveDate: string;
  promotionNote: string;
};

type BonusInput = {
  staffId: string;
  label: string;
  percent: number;
  year: number;
};

type Props = {
  staff: Staff[];
  payslips: Payslip[];
  bonuses: AnnualBonus[];
  branches: Branch[];
  defaultBranchId: string;
  salaryWallet: WalletLedgerEntry;
  reserveWallet: WalletLedgerEntry;
  farm: FarmProfile;
  proUnlocked: boolean;
  /** Opens the rewarded video that unlocks one payroll sheet download. */
  onRequirePro: (run: () => void) => void;
  canEdit: boolean;
  onAddStaff: (input: StaffInput) => void;
  onUpdateStaff: (id: string, input: StaffInput) => void;
  onApproveStaff: (id: string) => void;
  onApproveAllStaff: () => void;
  onRemoveStaff: (id: string) => void;
  onPaySalaries: (month: string) => void;
  onAddBonus: (input: BonusInput) => void;
  onPayBonus: (bonusId: string) => void;
  onRemoveBonus: (id: string) => void;
  onToggleSpecialPartner: (id: string) => void;
  assets: RevenueAsset[];
  assetExpenses: Expense[];
  accounts: AccountSummary[];
  accountsError: string | null;
  onCreateAccount: (input: {
    staffId: string;
    name: string;
    username: string;
    password: string;
  }) => Promise<string | null>;
  onResetAccountPassword: (username: string, password: string) => Promise<string | null>;
  onRemoveAccount: (username: string) => Promise<string | null>;
  onRefreshAccounts: () => void;
  invites: StaffInvite[];
  invitesError: string | null;
  invitesBusy: boolean;
  onCreateInvite: (input: {
    name: string;
    phone: string;
    role: string;
  }) => Promise<string | null>;
  onRefreshInvites: () => void;
};

const emptyDraft = (branchId: string): StaffInput => ({
  name: "",
  jobTitle: "",
  monthlySalary: 0,
  branchId,
  permissions: defaultPermissionsForTitle(""),
  effectiveDate: todayIso(),
  promotionNote: "",
});

/**
 * Salary tab: staff IDs, job-title percentages, the monthly payroll run and
 * annual bonuses paid from the reserve wallet. Only admin can edit or pay.
 */
export default function SalariesPanel({
  staff,
  payslips,
  bonuses,
  branches,
  defaultBranchId,
  salaryWallet,
  reserveWallet,
  farm,
  proUnlocked,
  onRequirePro,
  canEdit,
  onAddStaff,
  onUpdateStaff,
  onApproveStaff,
  onApproveAllStaff,
  onRemoveStaff,
  onPaySalaries,
  onAddBonus,
  onPayBonus,
  onRemoveBonus,
  onToggleSpecialPartner,
  assets,
  assetExpenses,
  accounts,
  accountsError,
  onCreateAccount,
  onResetAccountPassword,
  onRemoveAccount,
  onRefreshAccounts,
  invites,
  invitesError,
  invitesBusy,
  onCreateInvite,
  onRefreshInvites,
}: Props) {
  const [draft, setDraft] = useState<StaffInput>(() => emptyDraft(defaultBranchId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [staffSaved, setStaffSaved] = useState(false);
  const [month, setMonth] = useState(monthKey());
  const [bonusStaffId, setBonusStaffId] = useState(staff[0]?.id ?? "");
  const [bonusLabel, setBonusLabel] = useState("Annual bonus");
  const [bonusPercent, setBonusPercent] = useState(0);
  const [bonusYear, setBonusYear] = useState(new Date().getFullYear());
  const [busyPayslipId, setBusyPayslipId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const salaryBalance = salaryWallet.balance;
  const payable = Math.max(0, salaryBalance);
  const monthPayslips = payslips.filter(
    (payslip) => payslip.kind === "salary" && payslip.month === month,
  );
  const monthPaid = round2(monthPayslips.reduce((sum, payslip) => sum + payslip.amount, 0));
  const reservedWallet = Math.max(0, reserveWallet.balance);

  const partners = staff.filter((member) => member.specialPartner);
  const assetShares = assets
    .filter((asset) => asset.purchased)
    .map((asset) => ({ asset, ledger: assetLedger(asset, assetExpenses) }));

  // Drivers take commission from the Aboboyaa before remitting; they never enter payroll.
  const payrollStaff = staff.filter(onCompanyPayroll);
  const approvedStaff = payrollStaff.filter(salaryApproved);
  const pendingStaff = payrollStaff.filter((member) => !salaryApproved(member));
  const approvableStaff = pendingStaff.filter((member) => member.monthlySalary > 0);
  const unapprovedTotal = round2(
    pendingStaff.reduce((sum, member) => sum + salaryForMonth(member, month), 0),
  );
  // Agreed pay still to be released this month drives the pro-rata split.
  const runCommitted = round2(
    approvedStaff
      .filter((member) => !alreadyPaid(payslips, member.id, month))
      .reduce((sum, member) => sum + salaryForMonth(member, month), 0),
  );

  const payrollRows = useMemo(
    () =>
      staff.map((member) => {
        const paid = alreadyPaid(payslips, member.id, month);
        const payableSalary = salaryForMonth(member, month);
        const eligible = onCompanyPayroll(member);
        const approved = eligible && salaryApproved(member);
        return {
          member,
          paid,
          approved,
          eligible,
          salary: payableSalary,
          amount: approved ? salaryPayable(payableSalary, runCommitted, payable) : 0,
        };
      }),
    [staff, payslips, month, payable, runCommitted],
  );
  const payrollTotal = round2(
    payrollRows.filter((row) => !row.paid).reduce((sum, row) => sum + row.amount, 0),
  );
  const unpaidRows = payrollRows.filter((row) => !row.paid && row.amount > 0);

  const sheetData: PayrollSheetData = {
    farmName: farm.name,
    farmDetails: farm.details,
    generatedLabel: formatPlantedDate(todayIso()),
    monthKey: month,
    monthLabel: formatMonth(month),
    rows: payrollStaff.map((member) => {
      const paid = alreadyPaid(payslips, member.id, month);
      const approved = salaryApproved(member);
      const monthSalary = salaryForMonth(member, month);
      return {
        staffId: member.id,
        name: member.name,
        jobTitle: member.jobTitle,
        branch: branches.find((branch) => branch.id === member.branchId)?.name ?? "—",
        joinedLabel: formatPlantedDate(member.joinedAt.slice(0, 10)),
        monthlySalary: monthSalary,
        status: approved ? "Approved" : monthSalary > 0 ? "Pending" : "No figure",
        thisMonth: paid
          ? paid.amount
          : approved
            ? salaryPayable(monthSalary, runCommitted, payable)
            : null,
      };
    }),
    approvedTotal: round2(
      approvedStaff.reduce((sum, member) => sum + salaryForMonth(member, month), 0),
    ),
    pendingTotal: unapprovedTotal,
    monthTotal: monthPaid,
  };

  const orderedPayslips = useMemo(
    () => [...payslips].sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [payslips],
  );

  const canSaveStaff =
    draft.name.trim().length > 0 &&
    draft.jobTitle.trim().length > 0 &&
    (draft.monthlySalary > 0 || isDriverTitle(draft.jobTitle));
  const editingMember = editingId ? staff.find((member) => member.id === editingId) ?? null : null;

  const planJob = jobTitleInfo(draft.jobTitle);
  const isCustomTitle = draft.jobTitle.trim().length > 0 && !planJob;
  const planBand =
    planJob && planJob.min != null && planJob.max != null
      ? { min: planJob.min, max: planJob.max }
      : null;
  // What is left of the salaries wallet once the month's approved pay is set aside.
  const walletRoom = round2(Math.max(0, payable - runCommitted));
  // The plan's mid-band figure, trimmed to what the wallet can still fund this month.
  const suggestedSalary = planBand
    ? round2(Math.min((planBand.min + planBand.max) / 2, walletRoom))
    : 0;
  const suggestedBelowPlan = planBand != null && suggestedSalary < planBand.min;

  function change(patch: Partial<StaffInput>) {
    setDraft((current) => ({ ...current, ...patch }));
    setStaffSaved(false);
  }

  function resetStaffForm() {
    setDraft(emptyDraft(defaultBranchId));
    setEditingId(null);
  }

  function submitStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSaveStaff) return;
    const input: StaffInput = {
      name: draft.name.trim(),
      jobTitle: draft.jobTitle.trim(),
      monthlySalary: Math.max(0, round2(draft.monthlySalary)),
      branchId: draft.branchId || defaultBranchId,
      permissions: draft.permissions,
      effectiveDate: draft.effectiveDate || todayIso(),
      promotionNote: draft.promotionNote.trim(),
    };
    if (editingId) {
      onUpdateStaff(editingId, input);
      resetStaffForm();
      return;
    }
    onAddStaff(input);
    resetStaffForm();
    setStaffSaved(true);
  }

  function startEdit(member: Staff) {
    setEditingId(member.id);
    setStaffSaved(false);
    setDraft({
      name: member.name,
      jobTitle: member.jobTitle,
      monthlySalary: member.monthlySalary,
      branchId: member.branchId,
      permissions: member.permissions ?? defaultPermissionsForTitle(member.jobTitle),
      effectiveDate: todayIso(),
      promotionNote: "",
    });
  }

  function paySalaries() {
    if (unpaidRows.length === 0) return;
    const confirmed = window.confirm(
      `Pay ${formatCurrency(payrollTotal)} to ${unpaidRows.length} staff for ${formatMonth(month)}? This comes out of the salaries wallet.`,
    );
    if (!confirmed) return;
    onPaySalaries(month);
  }

  function submitBonus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bonusStaffId || bonusPercent <= 0) return;
    onAddBonus({
      staffId: bonusStaffId,
      label: bonusLabel.trim() || "Annual bonus",
      percent: Math.min(100, bonusPercent),
      year: bonusYear,
    });
    setBonusPercent(0);
    setBonusLabel("Annual bonus");
  }

  async function download(payslip: Payslip) {
    setBusyPayslipId(payslip.id);
    try {
      await downloadPayslipPdf(
        payslip,
        farm,
        staff.find((member) => member.id === payslip.staffId)?.specialPartner === true,
      );
    } finally {
      setBusyPayslipId(null);
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            👷
          </span>
          <div>
            <h2 className="panel-title">Salaries</h2>
            <p className="panel-sub">
              Staff IDs, plan-based monthly pay and payroll from the salaries wallet
            </p>
          </div>
        </div>
        <span className="chip">33.33% of completed sales</span>
      </div>

      <div className="sales-summary salary-summary">
        <div className={`summary-stat ${salaryBalance < 0 ? "summary-stat--loss" : ""}`}>
          <span className="summary-label">Salary wallet</span>
          <span className="summary-value">{formatCurrency(salaryBalance)}</span>
          <span className="summary-sub">
            {formatCurrency(salaryWallet.funded)} funded · {formatCurrency(salaryWallet.payroll)}{" "}
            paid out
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Staff on payroll</span>
          <span className="summary-value">{approvedStaff.length}</span>
          <span className="summary-sub">
            {pendingStaff.length} awaiting admin approval
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Paid this month</span>
          <span className="summary-value">{formatCurrency(monthPaid)}</span>
          <span className="summary-sub">{formatMonth(month)}</span>
        </div>
        <div className={`summary-stat ${reserveWallet.balance < 0 ? "summary-stat--loss" : ""}`}>
          <span className="summary-label">Reserve wallet for bonuses</span>
          <span className="summary-value">{formatCurrency(reserveWallet.balance)}</span>
          <span className="summary-sub">Bonuses are a % of this wallet</span>
        </div>
      </div>

      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>{editingId ? "Edit staff member" : "Add a staff member"}</h3>
            <span className="card-kicker">
              {editingId ? `ID ${editingId}` : `Next ID ${nextStaffId(staff)}`}
            </span>
          </div>

          {canEdit ? (
            <form className="stack-form" onSubmit={submitStaff}>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="staff-name">Full name</label>
                </div>
                <input
                  id="staff-name"
                  type="text"
                  className="text-input"
                  value={draft.name}
                  maxLength={60}
                  placeholder="e.g. Ama Owusu"
                  onChange={(event) => change({ name: event.target.value })}
                />
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="staff-title">Job title</label>
                  <span className="field-hint">Master plan</span>
                </div>
                <select
                  id="staff-title"
                  className="select-input"
                  value={draft.jobTitle}
                  onChange={(event) => {
                    const jobTitle = event.target.value;
                    // Defaults for the new title, plus every non-conflicting tool
                    // the person already had from their previous role.
                    change({
                      jobTitle,
                      permissions: editingId
                        ? cumulativePermissions(
                            draft.jobTitle,
                            jobTitle,
                            draft.permissions,
                          )
                        : defaultPermissionsForTitle(jobTitle),
                    });
                  }}
                >
                  <option value="">Choose a job title…</option>
                  {JOB_TITLES.map((job) => (
                    <option key={job.title} value={job.title}>
                      {job.title}
                    </option>
                  ))}
                  {isCustomTitle ? (
                    <option value={draft.jobTitle}>{draft.jobTitle} (custom)</option>
                  ) : null}
                </select>
                {planJob ? (
                  <div className="salary-suggest">
                    <p className="salary-suggest-band">
                      {planBand ? (
                        <>
                          Plan pay: <b>{formatCurrency(planBand.min)}</b> –{" "}
                          <b>{formatCurrency(planBand.max)}</b> / month each
                        </>
                      ) : (
                        "No fixed monthly salary in the plan"
                      )}
                    </p>
                    <p className="field-hint">{planJob.note}</p>
                    {planBand ? (
                      <>
                        <p className="field-hint">
                          Salaries wallet has {formatCurrency(walletRoom)} spare this month once
                          approved pay is set aside, so the suggested figure is{" "}
                          {formatCurrency(suggestedSalary)}.
                        </p>
                        {suggestedBelowPlan ? (
                          <p className="wallet-warning">
                            That is below the plan&apos;s {formatCurrency(planBand.min)} floor —
                            the wallet cannot fund the full band yet. Hire at the affordable figure
                            or wait for completed sales to refill the wallet.
                          </p>
                        ) : null}
                        {suggestedSalary > 0 ? (
                          <button
                            type="button"
                            className="button-ghost button-ghost--small"
                            onClick={() => change({ monthlySalary: suggestedSalary })}
                          >
                            Use {formatCurrency(suggestedSalary)} / month
                          </button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="staff-salary">Monthly salary</label>
                  <span className="field-hint">GH₵ / month</span>
                </div>
                <NumberInput
                  id="staff-salary"
                  value={draft.monthlySalary}
                  min={0}
                  max={100000}
                  ariaLabel="Agreed monthly salary in cedis"
                  onChange={(value) => change({ monthlySalary: value })}
                />
                <p className="field-hint">
                  Paid from the salaries wallet. When the wallet holds less than the agreed
                  salaries, the month is shared out in proportion to these figures.
                </p>
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="staff-branch">Branch</label>
                </div>
                <select
                  id="staff-branch"
                  className="select-input"
                  value={draft.branchId}
                  onChange={(event) => change({ branchId: event.target.value })}
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="feature-switches">
                <legend>What this person can see</legend>
                <p className="field-hint">
                  Chosen farm by farm. Applied live the moment you save. The ⭐ partner badge
                  and driver payroll exclusion stay independent of these toggles.
                </p>
                {FEATURE_GROUPS.map((group) => {
                  const features = FEATURES.filter((feature) => feature.farm === group.id);
                  if (features.length === 0) return null;
                  return (
                    <div key={group.id} className="feature-group">
                      <p className="feature-group-label">{group.label}</p>
                      <p className="field-hint">{group.hint}</p>
                      {features.map((feature) => (
                        <label key={feature.key} className="feature-switch">
                          <input
                            type="checkbox"
                            checked={draft.permissions[feature.key]}
                            onChange={(event) =>
                              change({
                                permissions: {
                                  ...draft.permissions,
                                  [feature.key]: event.target.checked,
                                },
                              })
                            }
                          />
                          <span>
                            <strong>{feature.label}</strong>
                            <span className="field-hint">{feature.description}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  );
                })}
              </fieldset>

              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="staff-effective">Effective date</label>
                  </div>
                  <input
                    id="staff-effective"
                    type="date"
                    className="date-input"
                    value={draft.effectiveDate}
                    onChange={(event) => change({ effectiveDate: event.target.value })}
                  />
                  <p className="field-hint">
                    New pay applies from this month forward; earlier payroll stays intact.
                  </p>
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="staff-promotion-note">Promotion note</label>
                  </div>
                  <input
                    id="staff-promotion-note"
                    type="text"
                    className="text-input"
                    maxLength={140}
                    placeholder="Optional reason for the change"
                    value={draft.promotionNote}
                    onChange={(event) => change({ promotionNote: event.target.value })}
                  />
                </div>
              </div>

              {editingMember && (editingMember.promotionHistory ?? []).length > 0 ? (
                <details className="promotion-history" open>
                  <summary>📜 Promotion &amp; Salary History</summary>
                  <ul>
                    {[...(editingMember.promotionHistory ?? [])].reverse().map((entry) => (
                      <li key={entry.id}>
                        <span className="promotion-date">
                          Effective {formatPlantedDate(entry.effectiveDate)} · recorded{" "}
                          {formatPlantedDate(entry.recordedAt.slice(0, 10))}
                        </span>
                        <strong>
                          {entry.previousTitle || "—"} → {entry.newTitle}
                        </strong>
                        <span>
                          {formatCurrency(entry.previousSalary)} →{" "}
                          {formatCurrency(entry.newSalary)} / month
                          {entry.previousPartner !== entry.partner
                            ? ` · ⭐ partner ${entry.partner ? "assigned" : "removed"}`
                            : ""}
                        </span>
                        <span className="field-hint">
                          Updated by {entry.updatedBy}
                          {entry.note ? ` · ${entry.note}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}

              <button
                type="submit"
                className="button-primary button-primary--block"
                disabled={!canSaveStaff}
              >
                {editingId ? "Save changes" : "Add staff & generate ID"}
              </button>
              {editingId ? (
                <button type="button" className="button-ghost" onClick={resetStaffForm}>
                  Cancel edit
                </button>
              ) : null}
            </form>
          ) : (
            <p className="log-empty log-empty--flush">
              Staff records are managed by admin. Ask admin to add or change a job title.
            </p>
          )}

          {staffSaved ? <p className="save-note">✓ Staff member added and ID generated.</p> : null}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Staff &amp; job titles</h3>
            <span className="card-kicker">
              {staff.length} {staff.length === 1 ? "person" : "people"}
            </span>
            {canEdit && approvableStaff.length > 0 ? (
              <button
                type="button"
                className="button-ghost button-ghost--small"
                onClick={onApproveAllStaff}
              >
                Approve all {approvableStaff.length}
              </button>
            ) : null}
          </div>

          {staff.length === 0 ? (
            <p className="log-empty log-empty--flush">No staff added yet.</p>
          ) : (
            <div className="sales-table-wrap">
              <table className="sales-table staff-table">
                <thead>
                  <tr>
                    <th scope="col">Staff ID</th>
                    <th scope="col">Name</th>
                    <th scope="col">Job title</th>
                    <th scope="col" className="num">
                      Monthly pay
                    </th>
                    <th scope="col" className="num">
                      This month
                    </th>
                    {canEdit ? <th scope="col">Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {staff.map((member) => {
                    const paid = alreadyPaid(payslips, member.id, month);
                    const eligible = onCompanyPayroll(member);
                    const approved = eligible && salaryApproved(member);
                    const monthSalary = salaryForMonth(member, month);
                    return (
                      <tr key={member.id}>
                        <td>
                          <span className="staff-id">{member.id}</span>
                        </td>
                        <td>
                          {member.name}
                          {member.specialPartner ? (
                            <span className="partner-badge">⭐ Special Business Partner</span>
                          ) : null}
                          <span className="staff-branch-note">
                            {branches.find((branch) => branch.id === member.branchId)?.name ?? ""}
                          </span>
                        </td>
                        <td>{member.jobTitle}</td>
                        <td className="num">
                          {!eligible
                            ? "Commission — not on payroll"
                            : member.monthlySalary > 0
                              ? `${formatCurrency(member.monthlySalary)} / mo`
                              : "Pool / commission"}
                          {eligible && !approved ? <span className="pending-tag">pending</span> : null}
                          {monthSalary !== member.monthlySalary && eligible ? (
                            <span className="staff-branch-note">
                              {formatMonth(month)}: {formatCurrency(monthSalary)}
                            </span>
                          ) : null}
                        </td>
                        <td className="num sale-total">
                          {!eligible
                            ? "—"
                            : paid
                              ? formatCurrency(paid.amount)
                              : approved
                                ? formatCurrency(salaryPayable(monthSalary, runCommitted, payable))
                                : "—"}
                          {paid ? <span className="paid-tag">paid</span> : null}
                        </td>
                        {canEdit ? (
                          <td>
                            <div className="table-actions">
                              {eligible && member.monthlySalary > 0 && !approved ? (
                                <button
                                  type="button"
                                  className="link-button"
                                  onClick={() => onApproveStaff(member.id)}
                                >
                                  Approve pay
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => onToggleSpecialPartner(member.id)}
                                disabled={
                                  !member.specialPartner && partners.length >= MAX_SPECIAL_PARTNERS
                                }
                                title={
                                  member.specialPartner
                                    ? "Remove the Special Business Partner badge"
                                    : `Assign ⭐ Special Business Partner (max ${MAX_SPECIAL_PARTNERS})`
                                }
                              >
                                {member.specialPartner ? "Remove ⭐" : "⭐ Partner"}
                              </button>
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => startEdit(member)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="link-button link-button--danger"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Remove ${member.name} from staff? Payslips already issued stay in the record.`,
                                    )
                                  ) {
                                    onRemoveStaff(member.id);
                                  }
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </div>

      {canEdit ? (
        <div className="access-wrap">
          <AccessManager
            staff={staff}
            branches={branches}
            accounts={accounts}
            error={accountsError}
            onCreate={onCreateAccount}
            onReset={onResetAccountPassword}
            onRemove={onRemoveAccount}
            onRefresh={onRefreshAccounts}
          />
          <StaffInvites
            farmName={farm.name}
            invites={invites}
            error={invitesError}
            busy={invitesBusy}
            onCreate={onCreateInvite}
            onRefresh={onRefreshInvites}
          />
        </div>
      ) : null}

      <div className="entry-grid">
        <article className="card">
          <div className="card-head">
            <h3>Monthly payroll</h3>
            <span className="card-kicker">Agreed monthly figures</span>
          </div>

          <div className="field-row">
            <div className="field">
              <div className="field-label">
                <label htmlFor="payroll-month">Pay month</label>
              </div>
              <input
                id="payroll-month"
                type="month"
                className="date-input"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </div>
            <div className="field">
              <div className="field-label">
                <label>Salary wallet available</label>
              </div>
              <p className="payroll-available">{formatCurrency(payable)}</p>
            </div>
          </div>

          {salaryBalance < 0 ? (
            <p className="wallet-warning">
              The salary wallet is overdrawn by {formatCurrency(Math.abs(salaryBalance))}. New
              completed sales must refill it before staff can be paid.
            </p>
          ) : null}

          {runCommitted > payable ? (
            <p className="wallet-warning">
              Agreed salaries total {formatCurrency(runCommitted)} but the wallet holds{" "}
              {formatCurrency(payable)}. This month pays each person in proportion to their agreed
              figure.
            </p>
          ) : null}

          {pendingStaff.length > 0 ? (
            <p className="wallet-warning">
              {pendingStaff.length} {pendingStaff.length === 1 ? "person" : "people"} awaiting
              admin approval on {formatCurrency(unapprovedTotal)} of agreed pay. They stay out of
              the payroll until approved.
            </p>
          ) : null}

          {staff.length === 0 ? (
            <p className="log-empty log-empty--flush">Add staff to run a payroll.</p>
          ) : (
            <ul className="payroll-list">
              {payrollRows.map(({ member, paid, approved, amount, eligible, salary }) => (
                <li key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <span className="payroll-meta">
                      {member.id} · {member.jobTitle} ·{" "}
                      {!eligible
                        ? "Aboboyaa commission — excluded from company payroll"
                        : salary > 0
                          ? `${formatCurrency(salary)} agreed`
                          : "no fixed salary"}
                      {member.specialPartner ? " · ⭐ Special Business Partner" : ""}
                      {eligible && !approved ? " · awaiting approval" : ""}
                    </span>
                  </div>
                  <span className={`payroll-amount ${paid ? "payroll-amount--paid" : ""}`}>
                    {approved ? formatCurrency(paid ? paid.amount : amount) : "—"}
                    {paid ? " · paid" : approved && amount < member.monthlySalary ? " · part pay" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="payroll-total">
            <span>
              {unpaidRows.length} to pay · {percentOf(payrollTotal, payable)}% of the wallet
            </span>
            <strong>{formatCurrency(payrollTotal)}</strong>
          </div>

          {canEdit ? (
            <button
              type="button"
              className="button-primary button-primary--block"
              onClick={paySalaries}
              disabled={unpaidRows.length === 0}
            >
              Pay salaries for {formatMonth(month)}
            </button>
          ) : (
            <p className="field-hint">Only admin can release the month&apos;s salary.</p>
          )}
          <p className="field-hint">
            Paying records a payslip for each staff member, deducts the total from the salaries
            wallet, and makes the payslip downloadable on their tab.
          </p>
          <button
            type="button"
            className="button-ghost button-primary--block"
            onClick={() => setSheetOpen(true)}
          >
            Payroll sheet — PDF, image or print
          </button>
          <p className="field-hint">
            One spreadsheet of every staff member with their approved monthly salary, sharable as
            a PDF, an image or a printed page.
          </p>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Asset profit shares</h3>
            <span className="card-kicker">30 / 30 / 30 / 10</span>
          </div>
          {assetShares.length === 0 ? (
            <p className="log-empty log-empty--flush">
              No revenue-generating asset is active yet. Activate the Aboboyaa in Expenses → Asset
              wallet.
            </p>
          ) : (
            assetShares.map(({ asset, ledger }) => (
              <div key={asset.id} className="asset-shares-card">
                <p className="payroll-meta">
                  {asset.emoji} {asset.name} ·{" "}
                  {ledger.splitActive
                    ? "credit completed — 30/30/30/10 split active"
                    : `credit repayment active — ${formatCurrency(ledger.creditRemaining)} owed`}
                </p>
                <ul className="payroll-list">
                  <li>
                    <div>
                      <strong>Owner's salary / payout ledger</strong>
                      <span className="payroll-meta">
                        30% share · {formatCurrency(ledger.ownerPaid)} released
                      </span>
                    </div>
                    <span className="payroll-amount">
                      {formatCurrency(round2(ledger.ownerEarned - ledger.ownerPaid))}
                    </span>
                  </li>
                  <li>
                    <div>
                      <strong>⭐ {partners[0]?.name ?? "Special Business Partner #1"}</strong>
                      <span className="payroll-meta">
                        30% share · {formatCurrency(ledger.partner1Paid)} released
                      </span>
                    </div>
                    <span className="payroll-amount">
                      {formatCurrency(round2(ledger.partner1Earned - ledger.partner1Paid))}
                    </span>
                  </li>
                  <li>
                    <div>
                      <strong>⭐ {partners[1]?.name ?? "Special Business Partner #2"}</strong>
                      <span className="payroll-meta">
                        30% share · {formatCurrency(ledger.partner2Paid)} released
                      </span>
                    </div>
                    <span className="payroll-amount">
                      {formatCurrency(round2(ledger.partner2Earned - ledger.partner2Paid))}
                    </span>
                  </li>
                  <li>
                    <div>
                      <strong>Maintenance reserve</strong>
                      <span className="payroll-meta">10% ring-fenced · asset only</span>
                    </div>
                    <span className="payroll-amount">{formatCurrency(ledger.maintenanceReserve)}</span>
                  </li>
                </ul>
              </div>
            ))
          )}
          <p className="field-hint">
            Partner shares follow the ⭐ badges assigned in Staff &amp; job titles. Shares start only
            once the asset's purchase credit is fully repaid.
          </p>
        </article>

        <article className="card">
          <div className="card-head">
            <h3>Annual bonuses</h3>
            <span className="card-kicker">% of reserve wallet</span>
          </div>

          {canEdit ? (
            <form className="stack-form" onSubmit={submitBonus}>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="bonus-staff">Staff member</label>
                </div>
                <select
                  id="bonus-staff"
                  className="select-input"
                  value={bonusStaffId}
                  onChange={(event) => setBonusStaffId(event.target.value)}
                >
                  {staff.length === 0 ? <option value="">No staff yet</option> : null}
                  {staff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} · {member.id}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="bonus-label">Bonus name</label>
                  </div>
                  <input
                    id="bonus-label"
                    type="text"
                    className="text-input"
                    value={bonusLabel}
                    maxLength={40}
                    onChange={(event) => setBonusLabel(event.target.value)}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="bonus-year">Year</label>
                  </div>
                  <NumberInput
                    id="bonus-year"
                    value={bonusYear}
                    min={2000}
                    max={2100}
                    ariaLabel="Bonus year"
                    onChange={setBonusYear}
                  />
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="bonus-percent">Bonus share of reserve wallet</label>
                  <span className="field-hint">%</span>
                </div>
                <NumberInput
                  id="bonus-percent"
                  decimal
                  value={bonusPercent}
                  min={0}
                  max={100}
                  ariaLabel="Bonus share of the reserve wallet in percent"
                  onChange={setBonusPercent}
                />
                <p className="field-hint">
                  {bonusPercent > 0
                    ? `Worth ${formatCurrency(payrollAmount(bonusPercent, reservedWallet))} from ${formatCurrency(reservedWallet)} in reserve.`
                    : `Reserve wallet holds ${formatCurrency(reservedWallet)}.`}
                </p>
              </div>

              <button
                type="submit"
                className="button-primary button-primary--block"
                disabled={!bonusStaffId || bonusPercent <= 0}
              >
                Add annual bonus
              </button>
            </form>
          ) : (
            <p className="log-empty log-empty--flush">Bonuses are set by admin.</p>
          )}

          {bonuses.length > 0 ? (
            <ul className="bonus-list">
              {bonuses.map((bonus) => {
                const member = staff.find((person) => person.id === bonus.staffId);
                const payslip = bonus.paidPayslipId
                  ? payslips.find((item) => item.id === bonus.paidPayslipId) ?? null
                  : null;
                return (
                  <li key={bonus.id}>
                    <div>
                      <strong>{bonus.label}</strong>
                      <span className="payroll-meta">
                        {member?.name ?? "Former staff"} · {bonus.percent}% of reserve ·{" "}
                        {bonus.year}
                      </span>
                    </div>
                    <div className="bonus-side">
                      <span>{formatCurrency(payslip?.amount ?? payrollAmount(bonus.percent, reservedWallet))}</span>
                      {payslip ? (
                        <span className="paid-tag">paid</span>
                      ) : canEdit ? (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Pay ${formatCurrency(payrollAmount(bonus.percent, reservedWallet))} bonus to ${member?.name ?? "this staff member"} from the reserve wallet?`,
                              )
                            ) {
                              onPayBonus(bonus.id);
                            }
                          }}
                        >
                          Pay bonus
                        </button>
                      ) : null}
                      {canEdit ? (
                        <button
                          type="button"
                          className="link-button link-button--danger"
                          onClick={() => onRemoveBonus(bonus.id)}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="log-empty log-empty--flush">No annual bonuses added yet.</p>
          )}
        </article>
      </div>

      <article className="card sales-ledger">
        <div className="card-head">
          <h3>Payslips issued</h3>
          <span className="card-kicker">{orderedPayslips.length} total</span>
        </div>

        {orderedPayslips.length === 0 ? (
          <p className="log-empty log-empty--flush">
            No payslips yet. Pay a month&apos;s salaries and each staff member can download their
            payslip.
          </p>
        ) : (
          <div className="sales-table-wrap">
            <table className="sales-table payslip-table">
              <thead>
                <tr>
                  <th scope="col">Staff ID</th>
                  <th scope="col">Staff</th>
                  <th scope="col">Type</th>
                  <th scope="col">Period</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col">Paid</th>
                  <th scope="col">Payslip</th>
                </tr>
              </thead>
              <tbody>
                {orderedPayslips.map((payslip) => (
                  <tr key={payslip.id}>
                    <td>
                      <span className="staff-id">{payslip.staffId}</span>
                    </td>
                    <td>{payslip.staffName}</td>
                    <td>
                      <span className="expense-category">
                        {payslip.kind === "bonus" ? payslip.label : "Salary"}
                      </span>
                    </td>
                    <td>{formatMonth(payslip.month)}</td>
                    <td className="num sale-total">{formatCurrency(payslip.amount)}</td>
                    <td className="sale-date">{formatPlantedDate(payslip.paidAt.slice(0, 10))}</td>
                    <td>
                      <button
                        type="button"
                        className="link-button"
                        disabled={busyPayslipId === payslip.id}
                        onClick={() => void download(payslip)}
                      >
                        {busyPayslipId === payslip.id ? "Preparing…" : "Download PDF"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {sheetOpen ? (
        <PayrollSheetModal
          data={sheetData}
          proUnlocked={proUnlocked}
          onRequirePro={onRequirePro}
          onClose={() => setSheetOpen(false)}
        />
      ) : null}
    </section>
  );
}
