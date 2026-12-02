import { useMemo, useState, type FormEvent } from "react";
import {
  accraTodayIso,
  assetLedger,
  assetWeekStart,
  formatCurrency,
  formatPlantedDate,
  monthKey,
  percentOf,
  round2,
  type AssetPayoutRole,
  type Branch,
  type Expense,
  type RevenueAsset,
  type Staff,
} from "../types";
import NumberInput from "./NumberInput";

type SaleInput = {
  date: string;
  driverName: string;
  target: number;
  actual: number;
  notes: string;
};

type SetupInput = {
  purchaseDate: string;
  defaultDailyTarget: number;
  initialCredit: number;
};

type MaintenanceInput = {
  amount: number;
  date: string;
  note: string;
  item: string;
  loanTopUp: boolean;
};

type Props = {
  asset: RevenueAsset;
  expenses: Expense[];
  branches: Branch[];
  activeBranchId: string | null;
  specialPartners: Staff[];
  canEdit: boolean;
  onSetup: (patch: SetupInput & { purchased: boolean }) => void;
  onLogSale: (input: SaleInput) => void;
  onRemoveSale: (id: string) => void;
  onRepayCredit: (amount: number, date: string, note: string) => void;
  onMaintenance: (input: MaintenanceInput) => void;
  onPayout: (role: AssetPayoutRole, amount: number, note: string) => void;
};

type Tone = "above" | "met" | "short" | "muted";

function varianceBadge(actual: number, target: number): { label: string; tone: Tone } {
  if (target <= 0) return { label: "No target set", tone: "muted" };
  if (actual > target) return { label: "Above Target", tone: "above" };
  if (actual === target) return { label: "Target Met", tone: "met" };
  return { label: "Short", tone: "short" };
}

function sumTargets(entries: { target: number; actual: number }[]): {
  target: number;
  actual: number;
} {
  return entries.reduce(
    (totals, entry) => ({
      target: round2(totals.target + entry.target),
      actual: round2(totals.actual + entry.actual),
    }),
    { target: 0, actual: 0 },
  );
}

/**
 * Revenue-generating asset wallet: purchase activation, the three live
 * balances, the post-purchase daily takings log and the ring-fenced maintenance
 * spend that can never reach the owner's or partners' salary shares.
 */
export default function AssetWallet({
  asset,
  expenses,
  branches,
  activeBranchId,
  specialPartners,
  canEdit,
  onSetup,
  onLogSale,
  onRemoveSale,
  onRepayCredit,
  onMaintenance,
  onPayout,
}: Props) {
  const ledger = useMemo(() => assetLedger(asset, expenses), [asset, expenses]);
  const today = accraTodayIso();
  const activeBranch = activeBranchId ?? branches[0]?.id ?? "";

  const [setupDate, setSetupDate] = useState(asset.purchaseDate || today);
  const [setupTarget, setSetupTarget] = useState(asset.defaultDailyTarget);
  const [setupCredit, setSetupCredit] = useState(asset.initialCredit);

  const [saleDate, setSaleDate] = useState(today);
  const [driverName, setDriverName] = useState("");
  const [saleTarget, setSaleTarget] = useState(asset.defaultDailyTarget);
  const [actual, setActual] = useState(0);
  const [saleNotes, setSaleNotes] = useState("");

  const [repayAmount, setRepayAmount] = useState(0);
  const [repayDate, setRepayDate] = useState(today);
  const [repayNote, setRepayNote] = useState("");

  const [careAmount, setCareAmount] = useState(0);
  const [careDate, setCareDate] = useState(today);
  const [careItem, setCareItem] = useState("");
  const [careNote, setCareNote] = useState("");
  const [loanFlag, setLoanFlag] = useState(false);
  const [warning, setWarning] = useState("");
  const [careSaved, setCareSaved] = useState("");
  const [saleSaved, setSaleSaved] = useState(false);

  const entries = useMemo(
    () =>
      [...asset.salesEntries].sort(
        (a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt),
      ),
    [asset.salesEntries],
  );
  const allocationById = new Map(ledger.allocations.map((item) => [item.entryId, item]));

  const weekStart = assetWeekStart(today);
  const weekTotals = sumTargets(asset.salesEntries.filter((entry) => entry.date >= weekStart));
  const monthTotals = sumTargets(
    asset.salesEntries.filter((entry) => entry.date.slice(0, 7) === monthKey()),
  );

  const partner1 = specialPartners[0] ?? null;
  const partner2 = specialPartners[1] ?? null;

  function saveSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSetup({
      purchased: asset.purchased,
      purchaseDate: setupDate || today,
      defaultDailyTarget: round2(setupTarget),
      initialCredit: round2(setupCredit),
    });
  }

  function activate() {
    if (!canEdit) return;
    onSetup({
      purchased: true,
      purchaseDate: setupDate || today,
      defaultDailyTarget: round2(setupTarget || asset.defaultDailyTarget),
      initialCredit: round2(setupCredit || asset.initialCredit),
    });
  }

  function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || actual <= 0) return;
    onLogSale({
      date: saleDate || today,
      driverName: driverName.trim(),
      target: round2(saleTarget),
      actual: round2(actual),
      notes: saleNotes.trim(),
    });
    setDriverName("");
    setActual(0);
    setSaleNotes("");
    setSaleSaved(true);
  }

  function submitRepayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || repayAmount <= 0) return;
    onRepayCredit(round2(repayAmount), repayDate || today, repayNote.trim());
    setRepayAmount(0);
    setRepayNote("");
  }

  function submitMaintenance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWarning("");
    setCareSaved("");
    if (!canEdit || careAmount <= 0) return;
    const reserve = ledger.maintenanceReserve;
    if (careAmount > reserve && !loanFlag) {
      setWarning(
        `Only ${formatCurrency(reserve)} is available in the 10% maintenance reserve. An asset expense can never be paid from the owner's or partners' 30% salary shares — reduce the amount, or tick the owner out-of-pocket loan top-up for an emergency repair.`,
      );
      return;
    }
    onMaintenance({
      amount: round2(careAmount),
      date: careDate || today,
      note: careNote.trim(),
      item: careItem.trim() || "Asset upkeep",
      loanTopUp: loanFlag && careAmount > reserve,
    });
    setCareSaved(
      loanFlag && careAmount > reserve
        ? `Logged ${formatCurrency(careAmount)} against the asset, with the ${formatCurrency(
            round2(careAmount - Math.max(0, reserve)),
          )} shortfall recorded as an owner out-of-pocket loan.`
        : `Logged ${formatCurrency(careAmount)} from the 10% maintenance reserve.`,
    );
    setCareAmount(0);
    setCareItem("");
    setCareNote("");
    setLoanFlag(false);
  }

  return (
    <article className="card asset-wallet">
      <div className="card-head">
        <h3>
          <span aria-hidden="true">{asset.emoji}</span> Asset generating wallet — {asset.name}
        </h3>
        <div className="asset-head-side">
          <span className={`asset-state ${asset.purchased ? "asset-state--on" : ""}`}>
            {asset.purchased ? "✔ Asset purchased · Active" : "Not purchased"}
          </span>
          {asset.purchased && canEdit ? (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                if (
                  window.confirm(
                    "Mark this asset as not purchased? The wallet stays, but the daily sales log is hidden until it is activated again. Logged entries are kept.",
                  )
                ) {
                  onSetup({
                    purchased: false,
                    purchaseDate: asset.purchaseDate,
                    defaultDailyTarget: asset.defaultDailyTarget,
                    initialCredit: asset.initialCredit,
                  });
                }
              }}
            >
              Deactivate
            </button>
          ) : null}
        </div>
      </div>

      {!asset.purchased ? (
        <>
          <p className="dash-note">
            The daily sales log unlocks the moment the asset is marked purchased. Set the purchase
            date, the daily sales the driver is expected to collect, and any credit taken on the
            purchase.
          </p>
          {canEdit ? (
            <form className="stack-form" onSubmit={saveSetup}>
              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="asset-purchase-date">Purchase date</label>
                  </div>
                  <input
                    id="asset-purchase-date"
                    type="date"
                    className="date-input"
                    value={setupDate}
                    onChange={(event) => setSetupDate(event.target.value)}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="asset-default-target">Default daily sales target</label>
                    <span className="field-hint">GH₵ / day</span>
                  </div>
                  <NumberInput
                    id="asset-default-target"
                    decimal
                    value={setupTarget}
                    min={0}
                    max={1000000}
                    ariaLabel="Default daily asset sales target in cedis"
                    onChange={setSetupTarget}
                  />
                </div>
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="asset-credit">Initial credit / debt balance</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="asset-credit"
                  decimal
                  value={setupCredit}
                  min={0}
                  max={10000000}
                  ariaLabel="Initial credit balance in cedis"
                  onChange={setSetupCredit}
                />
                <p className="field-hint">
                  Leave at zero for an outright purchase. While any credit is owed, every cedi the
                  asset collects is held in the Credit Repayment Pool.
                </p>
              </div>
              <div className="asset-activate-row">
                <button type="button" className="button-primary" onClick={activate}>
                  ✅ Mark asset purchased &amp; activate
                </button>
                <button type="submit" className="button-ghost button-ghost--small">
                  Save setup for later
                </button>
              </div>
            </form>
          ) : (
            <p className="log-empty log-empty--flush">
              Only the owner or admin can set up and activate this asset.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="asset-pools">
            <div className="asset-pool">
              <span className="asset-pool-label">Credit Repayment Pool</span>
              <strong>{formatCurrency(ledger.creditPool)}</strong>
              <span className="asset-pool-sub">
                {ledger.creditRemaining > 0
                  ? "Holding takings until the purchase credit is cleared"
                  : "Credit completed — pool stays available for repayment records"}
              </span>
            </div>
            <div className="asset-pool asset-pool--reserve">
              <span className="asset-pool-label">10% Maintenance Reserve</span>
              <strong>{formatCurrency(ledger.maintenanceReserve)}</strong>
              <span className="asset-pool-sub">
                Fuel, repairs, oil, tires, DVLA &amp; insurance only ·{" "}
                {formatCurrency(ledger.maintenanceSpent)} spent
              </span>
            </div>
            <div className="asset-pool">
              <span className="asset-pool-label">Remaining Credit Balance</span>
              <strong>{formatCurrency(ledger.creditRemaining)}</strong>
              <span className="asset-pool-sub">
                {formatCurrency(ledger.creditRepaid)} of{" "}
                {formatCurrency(asset.initialCredit)} repaid
              </span>
            </div>
          </div>

          <p
            className={`asset-status ${ledger.creditRemaining > 0 ? "asset-status--credit" : "asset-status--clear"}`}
          >
            {ledger.creditRemaining > 0
              ? `🟡 Credit Repayment Active · ${formatCurrency(ledger.creditRemaining)} still owed`
              : "🟢 Credit Completed — 30/30/30/10 Split Active"}
          </p>

          {ledger.creditRemaining > 0 ? (
            <p className="asset-split-note">
              100% of every logged collection is held in the Credit Repayment Pool until the credit
              reaches zero. The 30/30/30/10 split starts automatically after that.
            </p>
          ) : (
            <div className="asset-splits">
              <div className="asset-split">
                <span>Owner&apos;s Salary / Payout Ledger</span>
                <strong>{formatCurrency(round2(ledger.ownerEarned - ledger.ownerPaid))}</strong>
                <span className="asset-pool-sub">
                  30% share accrued · {formatCurrency(ledger.ownerPaid)} released
                </span>
              </div>
              <div className="asset-split">
                <span>
                  ⭐ {partner1?.name ?? "Special Business Partner #1"}{" "}
                  {partner1 ? "" : "(not assigned)"}
                </span>
                <strong>
                  {formatCurrency(round2(ledger.partner1Earned - ledger.partner1Paid))}
                </strong>
                <span className="asset-pool-sub">
                  30% share accrued · {formatCurrency(ledger.partner1Paid)} released
                </span>
              </div>
              <div className="asset-split">
                <span>
                  ⭐ {partner2?.name ?? "Special Business Partner #2"}{" "}
                  {partner2 ? "" : "(not assigned)"}
                </span>
                <strong>
                  {formatCurrency(round2(ledger.partner2Earned - ledger.partner2Paid))}
                </strong>
                <span className="asset-pool-sub">
                  30% share accrued · {formatCurrency(ledger.partner2Paid)} released
                </span>
              </div>
              <div className="asset-split asset-split--reserve">
                <span>10% Maintenance Reserve</span>
                <strong>{formatCurrency(ledger.maintenanceReserve)}</strong>
                <span className="asset-pool-sub">Ring-fenced for the asset only</span>
              </div>
            </div>
          )}

          {canEdit && ledger.creditRemaining <= 0 ? (
            <div className="asset-payout-actions">
              {(
                [
                  ["owner", "Release owner 30%", ledger.ownerEarned - ledger.ownerPaid],
                  [
                    "partner1",
                    `Release ${partner1?.name ?? "partner 1"} 30%`,
                    ledger.partner1Earned - ledger.partner1Paid,
                  ],
                  [
                    "partner2",
                    `Release ${partner2?.name ?? "partner 2"} 30%`,
                    ledger.partner2Earned - ledger.partner2Paid,
                  ],
                ] as [AssetPayoutRole, string, number][]
              ).map(([role, label, due]) => (
                <button
                  key={role}
                  type="button"
                  className="button-ghost button-ghost--small"
                  disabled={due <= 0}
                  onClick={() => onPayout(role, round2(due), "Asset 30% share")}
                >
                  {label} · {formatCurrency(round2(due))}
                </button>
              ))}
            </div>
          ) : null}

          <div className="asset-columns">
            <section className="asset-block">
              <h4>
                Daily asset sales entry log{" "}
                <span className="card-kicker">Unlocked after purchase</span>
              </h4>
              {canEdit ? (
                <form className="stack-form" onSubmit={submitSale}>
                  <div className="field-row">
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="asset-sale-date">Date (Accra)</label>
                      </div>
                      <input
                        id="asset-sale-date"
                        type="date"
                        className="date-input"
                        value={saleDate}
                        onChange={(event) => setSaleDate(event.target.value)}
                      />
                    </div>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="asset-driver">Driver name</label>
                      </div>
                      <input
                        id="asset-driver"
                        type="text"
                        className="text-input"
                        value={driverName}
                        maxLength={60}
                        placeholder="e.g. Kwesi"
                        onChange={(event) => setDriverName(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="asset-sale-target">Daily sales target</label>
                        <span className="field-hint">GH₵</span>
                      </div>
                      <NumberInput
                        id="asset-sale-target"
                        decimal
                        value={saleTarget}
                        min={0}
                        max={1000000}
                        ariaLabel="Daily sales target in cedis"
                        onChange={setSaleTarget}
                      />
                    </div>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="asset-sale-actual">Actual amount collected</label>
                        <span className="field-hint">GH₵</span>
                      </div>
                      <NumberInput
                        id="asset-sale-actual"
                        decimal
                        value={actual}
                        min={0}
                        max={1000000}
                        ariaLabel="Actual amount collected in cedis"
                        onChange={setActual}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="asset-sale-notes">Notes (optional)</label>
                    </div>
                    <input
                      id="asset-sale-notes"
                      type="text"
                      className="text-input"
                      value={saleNotes}
                      maxLength={120}
                      placeholder="e.g. Market run, fuel top-up on the way"
                      onChange={(event) => setSaleNotes(event.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="button-primary button-primary--block"
                    disabled={actual <= 0}
                  >
                    ➕ Log daily asset sales
                  </button>
                  {saleSaved ? <p className="save-note">✓ Daily sales logged.</p> : null}
                </form>
              ) : (
                <p className="log-empty log-empty--flush">
                  Daily sales are entered by the owner or admin.
                </p>
              )}

              <div className="asset-totals">
                <div>
                  <span>This week</span>
                  <strong>
                    {formatCurrency(weekTotals.actual)}{" "}
                    <small>of {formatCurrency(weekTotals.target)}</small>
                  </strong>
                  <span className="asset-pool-sub">
                    {percentOf(weekTotals.actual, weekTotals.target)}% of target
                  </span>
                </div>
                <div>
                  <span>This month</span>
                  <strong>
                    {formatCurrency(monthTotals.actual)}{" "}
                    <small>of {formatCurrency(monthTotals.target)}</small>
                  </strong>
                  <span className="asset-pool-sub">
                    {percentOf(monthTotals.actual, monthTotals.target)}% of target
                  </span>
                </div>
              </div>
            </section>

            <section className="asset-block">
              <h4>Asset balances &amp; ring-fenced spend</h4>
              <p className="dash-note">
                Maintenance can only ever come out of the 10% reserve. Credit repayments come out of
                the Credit Repayment Pool. Neither can touch the owner or partner 30% shares.
              </p>
              <p className="asset-mini-row">
                <span>Credit pool available</span>
                <b>{formatCurrency(ledger.creditPool)}</b>
              </p>
              <p className="asset-mini-row">
                <span>10% maintenance reserve</span>
                <b>{formatCurrency(ledger.maintenanceReserve)}</b>
              </p>
              <p className="asset-mini-row">
                <span>Owner loan top-ups</span>
                <b>{formatCurrency(ledger.loaned)}</b>
              </p>

              {ledger.creditRemaining > 0 && canEdit ? (
                <form className="stack-form asset-stack" onSubmit={submitRepayment}>
                  <div className="field-label">
                    <label htmlFor="asset-repay">Credit / installment repayment</label>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <NumberInput
                        id="asset-repay"
                        decimal
                        value={repayAmount}
                        min={0}
                        max={Math.max(0, ledger.creditPool)}
                        ariaLabel="Credit repayment amount in cedis"
                        onChange={setRepayAmount}
                      />
                      <p className="field-hint">
                        Max {formatCurrency(Math.min(ledger.creditPool, ledger.creditRemaining))}{" "}
                        available in the pool.
                      </p>
                    </div>
                    <div className="field">
                      <input
                        type="date"
                        className="date-input"
                        value={repayDate}
                        onChange={(event) => setRepayDate(event.target.value)}
                        aria-label="Credit repayment date"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    className="text-input"
                    value={repayNote}
                    maxLength={80}
                    placeholder="Repayment note (optional)"
                    onChange={(event) => setRepayNote(event.target.value)}
                  />
                  <button
                    type="submit"
                    className="button-ghost button-ghost--block"
                    disabled={repayAmount <= 0 || repayAmount > ledger.creditPool}
                  >
                    Record credit repayment
                  </button>
                </form>
              ) : null}

              {canEdit ? (
                <form className="stack-form asset-stack" onSubmit={submitMaintenance}>
                  <div className="field-label">
                    <label htmlFor="asset-care-amount">Asset maintenance / operating expense</label>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <NumberInput
                        id="asset-care-amount"
                        decimal
                        value={careAmount}
                        min={0}
                        max={10000000}
                        ariaLabel="Asset maintenance amount in cedis"
                        onChange={setCareAmount}
                      />
                    </div>
                    <div className="field">
                      <input
                        type="date"
                        className="date-input"
                        value={careDate}
                        onChange={(event) => setCareDate(event.target.value)}
                        aria-label="Asset maintenance date"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    className="text-input"
                    value={careItem}
                    maxLength={80}
                    placeholder="Fuel, repairs, oil, tires, DVLA, insurance…"
                    onChange={(event) => setCareItem(event.target.value)}
                  />
                  <input
                    type="text"
                    className="text-input"
                    value={careNote}
                    maxLength={120}
                    placeholder="Notes (optional)"
                    onChange={(event) => setCareNote(event.target.value)}
                  />
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={loanFlag}
                      onChange={(event) => setLoanFlag(event.target.checked)}
                    />
                    <span>
                      Owner out-of-pocket loan top-up (admin only, emergency repairs)
                      <span className="field-hint">
                        Any amount above the reserve is recorded as an owner loan into the asset.
                        The 30% salary shares are never used.
                      </span>
                    </span>
                  </label>
                  <button
                    type="submit"
                    className="button-primary button-primary--block"
                    disabled={careAmount <= 0}
                  >
                    Log maintenance from 10% reserve
                  </button>
                  <p className="field-hint">
                    Available reserve: {formatCurrency(ledger.maintenanceReserve)}. Purchases are
                    logged under branch {branches.find((branch) => branch.id === activeBranch)?.name ?? "the active branch"}.
                  </p>
                  {warning ? <p className="wallet-warning">{warning}</p> : null}
                  {careSaved ? <p className="save-note">✓ {careSaved}</p> : null}
                </form>
              ) : (
                <p className="log-empty log-empty--flush">
                  Asset spending is recorded by the owner or admin.
                </p>
              )}
            </section>
          </div>

          <div className="sales-table-wrap">
            <table className="sales-table asset-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Driver</th>
                  <th scope="col" className="num">
                    Target
                  </th>
                  <th scope="col" className="num">
                    Actual
                  </th>
                  <th scope="col">Variance</th>
                  <th scope="col">Allocation</th>
                  <th scope="col" className="num">
                    Credit
                  </th>
                  {canEdit ? <th scope="col">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 8 : 7}>
                      No daily sales logged yet. The first entry starts the credit pool.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry) => {
                    const badge = varianceBadge(entry.actual, entry.target);
                    const allocation = allocationById.get(entry.id);
                    return (
                      <tr key={entry.id}>
                        <td>{formatPlantedDate(entry.date)}</td>
                        <td>{entry.driverName || "—"}</td>
                        <td className="num">{formatCurrency(entry.target)}</td>
                        <td className="num sale-total">{formatCurrency(entry.actual)}</td>
                        <td>
                          <span className={`asset-badge asset-badge--${badge.tone}`}>
                            {badge.label}
                          </span>
                          {entry.target > 0 ? (
                            <span className="asset-variance">
                              {entry.actual >= entry.target ? "+" : "−"}
                              {formatCurrency(Math.abs(round2(entry.actual - entry.target)))}
                            </span>
                          ) : null}
                        </td>
                        <td>
                          {allocation?.split
                            ? "30/30/30/10 split"
                            : allocation
                              ? "Credit pool"
                              : "Credit pool"}
                        </td>
                        <td className="num">
                          {allocation && allocation.credit > 0
                            ? formatCurrency(allocation.credit)
                            : "—"}
                        </td>
                        {canEdit ? (
                          <td>
                            <button
                              type="button"
                              className="link-button link-button--danger"
                              onClick={() => {
                                if (window.confirm("Remove this daily asset sale?")) {
                                  onRemoveSale(entry.id);
                                }
                              }}
                            >
                              Remove
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="dash-note">
            This week&apos;s takings {formatCurrency(weekTotals.actual)} of{" "}
            {formatCurrency(weekTotals.target)} target · this month{" "}
            {formatCurrency(monthTotals.actual)} of {formatCurrency(monthTotals.target)} ·{" "}
            {formatPercent(monthTotals.actual, monthTotals.target)} of the monthly target.
          </p>
        </>
      )}
    </article>
  );
}

function formatPercent(part: number, total: number): string {
  return `${percentOf(part, total)}%`;
}
