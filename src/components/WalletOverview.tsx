import { useState, type FormEvent } from "react";
import {
  DEFAULT_WALLET_CONFIG,
  WALLETS,
  formatCurrency,
  formatPlantedDate,
  investmentOutstanding,
  investmentRepaid,
  percentOf,
  round2,
  todayIso,
  walletName,
  type Branch,
  type Investment,
  type InvestmentInput,
  type WalletConfig,
  type WalletId,
  type WalletLedgerEntry,
} from "../types";
import NumberInput from "./NumberInput";

type Props = {
  ledger: WalletLedgerEntry[];
  completedSales: number;
  creditSales: number;
  config: WalletConfig;
  investments: Investment[];
  branches: Branch[];
  activeBranchId: string | null;
  canEdit: boolean;
  onSaveConfig: (config: WalletConfig) => void;
  onAddInvestment: (input: InvestmentInput) => void;
  onRepayInvestment: (
    investmentId: string,
    amount: number,
    date: string,
    note: string,
  ) => void;
  onRemoveInvestment: (id: string) => void;
};

function signedPercent(part: number, total: number): number {
  return percentOf(part, total);
}

/**
 * The three virtual wallets funded by completed sales, plus the owner/external
 * investment book. Balances are allowed to go negative when a wallet runs dry.
 */
export default function WalletOverview({
  ledger,
  completedSales,
  creditSales,
  config,
  investments,
  branches,
  activeBranchId,
  canEdit,
  onSaveConfig,
  onAddInvestment,
  onRepayInvestment,
  onRemoveInvestment,
}: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<WalletConfig>(config);
  const [investor, setInvestor] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amount, setAmount] = useState(0);
  const [dateInvested, setDateInvested] = useState(todayIso());
  const [repayWallet, setRepayWallet] = useState<WalletId>("reserve");
  const [saved, setSaved] = useState(false);

  const totalFunded = round2(ledger.reduce((sum, wallet) => sum + wallet.funded, 0));
  const totalBalance = round2(ledger.reduce((sum, wallet) => sum + wallet.balance, 0));
  const outstanding = round2(
    investments.reduce((sum, investment) => sum + investmentOutstanding(investment), 0),
  );
  const canAddInvestment = investor.trim().length > 0 && amount > 0;

  function openSettings() {
    setSettings(config);
    setSettingsOpen((current) => !current);
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSaveConfig({
      salaries: Math.min(100, Math.max(0, settings.salaries)),
      reserve: Math.min(100, Math.max(0, settings.reserve)),
      planting: Math.min(100, Math.max(0, settings.planting)),
      nutrientReserve: Math.min(100, Math.max(0, settings.nutrientReserve)),
    });
    setSettingsOpen(false);
  }

  function submitInvestment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAddInvestment) return;
    onAddInvestment({
      investor: investor.trim(),
      purpose: purpose.trim(),
      amount,
      dateInvested: dateInvested || todayIso(),
      repayWallet,
    });
    setInvestor("");
    setPurpose("");
    setAmount(0);
    setDateInvested(todayIso());
    setRepayWallet("reserve");
    setSaved(true);
  }

  return (
    <div className="wallet-section">
      <div className="wallet-head">
        <div>
          <h3 className="section-label">Virtual spending wallets</h3>
          <p className="wallet-hint">
            {formatCurrency(completedSales)} of completed sales split{" "}
            {WALLETS.map((wallet) => `${config[wallet.id]}%`).join(" / ")}
            {creditSales > 0
              ? ` · ${formatCurrency(creditSales)} still on credit is not allocated yet`
              : ""}
          </p>
        </div>
        <div className="wallet-head-side">
          <span className="chip">{formatCurrency(totalFunded)} funded</span>
          <span className={`chip ${totalBalance < 0 ? "chip--danger" : ""}`}>
            {formatCurrency(totalBalance)} across wallets
          </span>
        </div>
      </div>

      <div className="wallet-grid">
        {ledger.map((wallet) => {
          const remaining = wallet.funded > 0 ? Math.max(0, signedPercent(wallet.balance, wallet.funded)) : 0;
          return (
            <article
              key={wallet.id}
              className={`card wallet-card ${wallet.balance < 0 ? "wallet-card--negative" : ""}`}
            >
              <div className="card-head">
                <h3>{wallet.name}</h3>
                <span className="card-kicker">{wallet.percent}% of sales</span>
              </div>

              <p className={`wallet-balance ${wallet.balance < 0 ? "wallet-balance--negative" : ""}`}>
                {formatCurrency(wallet.balance)}
                <span className="wallet-balance-label">
                  {wallet.balance < 0 ? "overspent" : "available"}
                </span>
              </p>

              <span className="wallet-track">
                <span
                  className={`wallet-fill ${wallet.balance < 0 ? "wallet-fill--negative" : ""}`}
                  style={{ width: `${remaining}%` }}
                />
              </span>
              <p className="wallet-sub">
                {formatCurrency(wallet.funded)} funded · {formatCurrency(wallet.spent)} spent ·{" "}
                {wallet.funded > 0 ? `${remaining}% left` : "no funding yet"}
              </p>

              <ul className="wallet-lines">
                <li>
                  <span>Expenses</span>
                  <span>{formatCurrency(wallet.expenses)}</span>
                </li>
                {wallet.id === "salaries" ? (
                  <li>
                    <span>Salaries paid</span>
                    <span>{formatCurrency(wallet.payroll)}</span>
                  </li>
                ) : null}
                {wallet.id === "reserve" ? (
                  <li>
                    <span>Bonuses paid</span>
                    <span>{formatCurrency(wallet.bonuses)}</span>
                  </li>
                ) : null}
                {wallet.repayments > 0 ? (
                  <li>
                    <span>Investment repaid</span>
                    <span>{formatCurrency(wallet.repayments)}</span>
                  </li>
                ) : null}
              </ul>

              {wallet.id === "planting" ? (
                <div className="nutrient-box">
                  <div className="nutrient-head">
                    <span>Nutrient solution reserve · {config.nutrientReserve}%</span>
                    <span>{formatCurrency(wallet.nutrientRemaining)} left</span>
                  </div>
                  <span className="wallet-track wallet-track--tight">
                    <span
                      className="wallet-fill wallet-fill--nutrient"
                      style={{
                        width: `${
                          wallet.nutrientReserved > 0
                            ? Math.min(
                                100,
                                Math.max(
                                  0,
                                  (wallet.nutrientSpent / wallet.nutrientReserved) * 100,
                                ),
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </span>
                  <p className="wallet-sub">
                    {formatCurrency(wallet.nutrientReserved)} reserved ·{" "}
                    {formatCurrency(wallet.nutrientSpent)} used
                  </p>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {canEdit ? (
        <div className="wallet-settings">
          <button type="button" className="link-button" onClick={openSettings}>
            {settingsOpen ? "Close wallet settings" : "Wallet settings (admin)"}
          </button>
          {settingsOpen ? (
            <form className="wallet-settings-form" onSubmit={saveSettings}>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="wallet-shares">Share of completed sales (%)</label>
                </div>
                <div className="wallet-share-row">
                  <label className="wallet-share-field">
                    <span>Salaries</span>
                    <NumberInput
                      id="wallet-shares"
                      decimal
                      value={settings.salaries}
                      min={0}
                      max={100}
                      ariaLabel="Salaries wallet share of sales"
                      onChange={(value) => setSettings((c) => ({ ...c, salaries: value }))}
                    />
                  </label>
                  <label className="wallet-share-field">
                    <span>Reserve</span>
                    <NumberInput
                      decimal
                      value={settings.reserve}
                      min={0}
                      max={100}
                      ariaLabel="Reserve wallet share of sales"
                      onChange={(value) => setSettings((c) => ({ ...c, reserve: value }))}
                    />
                  </label>
                  <label className="wallet-share-field">
                    <span>Planting</span>
                    <NumberInput
                      decimal
                      value={settings.planting}
                      min={0}
                      max={100}
                      ariaLabel="Planting wallet share of sales"
                      onChange={(value) => setSettings((c) => ({ ...c, planting: value }))}
                    />
                  </label>
                  <label className="wallet-share-field">
                    <span>Nutrient reserve</span>
                    <NumberInput
                      decimal
                      value={settings.nutrientReserve}
                      min={0}
                      max={100}
                      ariaLabel="Nutrient solution share of the planting wallet"
                      onChange={(value) =>
                        setSettings((c) => ({ ...c, nutrientReserve: value }))
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="wallet-settings-actions">
                <span className="field-hint">
                  {round2(settings.salaries + settings.reserve + settings.planting)}% allocated
                </span>
                <button type="submit" className="button-ghost button-ghost--small">
                  Save wallet settings
                </button>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setSettings(DEFAULT_WALLET_CONFIG)}
                >
                  Reset to 33.33 / 33.33 / 33.33
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}

      <div className="entry-grid wallet-grid-2">
        <article className="card">
          <div className="card-head">
            <h3>Owner &amp; external investment</h3>
            <span className="card-kicker">
              {outstanding > 0 ? `${formatCurrency(outstanding)} outstanding` : "Nothing outstanding"}
            </span>
          </div>

          {canEdit ? (
            <form className="stack-form" onSubmit={submitInvestment}>
              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="investor-name">Investor</label>
                  </div>
                  <input
                    id="investor-name"
                    type="text"
                    className="text-input"
                    value={investor}
                    maxLength={60}
                    placeholder="e.g. Owner — Kofi Mensah"
                    onChange={(event) => {
                      setInvestor(event.target.value);
                      setSaved(false);
                    }}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="investor-purpose">Purpose</label>
                  </div>
                  <input
                    id="investor-purpose"
                    type="text"
                    className="text-input"
                    value={purpose}
                    maxLength={80}
                    placeholder="e.g. Tricycle for deliveries"
                    onChange={(event) => {
                      setPurpose(event.target.value);
                      setSaved(false);
                    }}
                  />
                </div>
              </div>

              <div className="field-row">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="investor-amount">Amount</label>
                    <span className="field-hint">GH₵</span>
                  </div>
                  <NumberInput
                    id="investor-amount"
                    decimal
                    value={amount}
                    min={0}
                    max={99999999}
                    ariaLabel="Investment amount in cedis"
                    onChange={(value) => {
                      setAmount(value);
                      setSaved(false);
                    }}
                  />
                </div>
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="investor-date">Date in</label>
                  </div>
                  <input
                    id="investor-date"
                    type="date"
                    className="date-input"
                    value={dateInvested}
                    onChange={(event) => setDateInvested(event.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <label htmlFor="investor-wallet">Repay from wallet</label>
                </div>
                <select
                  id="investor-wallet"
                  className="select-input"
                  value={repayWallet}
                  onChange={(event) => setRepayWallet(event.target.value as WalletId)}
                >
                  {WALLETS.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="button-primary button-primary--block"
                disabled={!canAddInvestment}
              >
                Record investment
              </button>
              {saved ? <p className="save-note">✓ Investment recorded.</p> : null}
            </form>
          ) : null}

          {investments.length === 0 ? (
            <p className="log-empty log-empty--flush">No owner or external investment logged yet.</p>
          ) : (
            <ul className="investment-list">
              {investments.map((investment) => (
                <InvestmentRow
                  key={investment.id}
                  investment={investment}
                  canEdit={canEdit}
                  branchLabel={
                    activeBranchId
                      ? branches.find((branch) => branch.id === activeBranchId)?.name ?? ""
                      : "All branches"
                  }
                  onRepay={onRepayInvestment}
                  onRemove={onRemoveInvestment}
                />
              ))}
            </ul>
          )}
        </article>

        <article className="card">
          <div className="card-head">
            <h3>How the wallets are spent</h3>
            <span className="card-kicker">Admin guide</span>
          </div>
          <ul className="wallet-guide">
            {WALLETS.map((wallet) => (
              <li key={wallet.id}>
                <span className={`wallet-dot wallet-dot--${wallet.id}`} />
                <div>
                  <strong>{wallet.name}</strong>
                  <p>{wallet.purpose}</p>
                </div>
                <span className="wallet-guide-share">{config[wallet.id]}%</span>
              </li>
            ))}
          </ul>
          <p className="field-hint">
            Wallets are allowed to go negative: an exhausted wallet still records the cost, so the
            shortfall stays visible until new sales fund it again.
          </p>
        </article>
      </div>
    </div>
  );
}

function InvestmentRow({
  investment,
  canEdit,
  onRepay,
  onRemove,
}: {
  investment: Investment;
  canEdit: boolean;
  branchLabel: string;
  onRepay: (investmentId: string, amount: number, date: string, note: string) => void;
  onRemove: (id: string) => void;
}) {
  const [repaying, setRepaying] = useState(false);
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const outstanding = investmentOutstanding(investment);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount <= 0) return;
    onRepay(investment.id, amount, todayIso(), note.trim());
    setAmount(0);
    setNote("");
    setRepaying(false);
  }

  return (
    <li className="investment-row">
      <div className="investment-top">
        <div>
          <strong>{investment.investor}</strong>
          <p className="investment-purpose">{investment.purpose || "No purpose given"}</p>
        </div>
        <div className="investment-money">
          <span>{formatCurrency(investment.amount)}</span>
          <small>
            {formatPlantedDate(investment.dateInvested)} · from{" "}
            {walletName(investment.repayWallet)}
          </small>
        </div>
      </div>

      <p className="investment-status">
        {outstanding > 0
          ? `${formatCurrency(investmentRepaid(investment))} repaid · ${formatCurrency(outstanding)} outstanding`
          : "Fully repaid"}
      </p>

      {canEdit ? (
        <div className="investment-actions">
          {outstanding > 0 ? (
            <button type="button" className="link-button" onClick={() => setRepaying((c) => !c)}>
              {repaying ? "Cancel repayment" : "Record repayment"}
            </button>
          ) : null}
          <button
            type="button"
            className="link-button link-button--danger"
            onClick={() => {
              if (window.confirm(`Remove the investment from ${investment.investor}?`)) {
                onRemove(investment.id);
              }
            }}
          >
            Delete
          </button>
        </div>
      ) : null}

      {repaying ? (
        <form className="repay-form" onSubmit={submit}>
          <NumberInput
            decimal
            value={amount}
            min={0}
            max={99999999}
            ariaLabel="Repayment amount in cedis"
            onChange={setAmount}
          />
          <input
            type="text"
            className="text-input"
            value={note}
            maxLength={60}
            placeholder="Repayment note"
            aria-label="Repayment note"
            onChange={(event) => setNote(event.target.value)}
          />
          <button type="submit" className="button-ghost button-ghost--small" disabled={amount <= 0}>
            Repay from {walletName(investment.repayWallet)}
          </button>
        </form>
      ) : null}
    </li>
  );
}
