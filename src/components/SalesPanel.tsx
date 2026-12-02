import { useRef, useState, type FormEvent } from "react";
import type { Crop } from "../crops";
import {
  formatCount,
  formatCurrency,
  formatCustomer,
  formatPlantedDate,
  paymentStatus,
  paymentStatusLabel,
  receiptLabel,
  saleBalance,
  saleDiscount,
  saleSubtotal,
  saleTaxable,
  saleTotal,
  saleVat,
  salesSummary,
  todayIso,
  type Branch,
  type FarmProfile,
  type Sale,
  type SaleInput,
} from "../types";
import FarmProfileCard from "./FarmProfileCard";
import NumberInput from "./NumberInput";

type Props = {
  crop: Crop;
  sales: Sale[];
  farm: FarmProfile;
  branches: Branch[];
  defaultBranchId: string;
  onAddSale: (input: SaleInput) => Sale;
  onUpdateSale: (id: string, input: SaleInput) => void;
  onRemoveSale: (id: string) => void;
  onUpdateFarm: (patch: Partial<FarmProfile>) => void;
  onOpenReceipt: (saleId: string) => void;
};

type Draft = {
  branchId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  vatRate: number;
  cashAmount: number;
  dateSold: string;
  customerName: string;
  customerContact: string;
};

function freshDraft(branchId: string): Draft {
  return {
    branchId,
    quantity: 0,
    unitPrice: 0,
    discount: 0,
    vatRate: 0,
    cashAmount: 0,
    dateSold: todayIso(),
    customerName: "",
    customerContact: "",
  };
}

export default function SalesPanel({
  crop,
  sales,
  farm,
  branches,
  defaultBranchId,
  onAddSale,
  onUpdateSale,
  onRemoveSale,
  onUpdateFarm,
  onOpenReceipt,
}: Props) {
  const [draft, setDraft] = useState<Draft>(() => freshDraft(defaultBranchId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<Sale | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const totals = salesSummary(sales);
  const ordered = [...sales].sort(
    (a, b) => b.dateSold.localeCompare(a.dateSold) || b.receiptNumber - a.receiptNumber,
  );
  const draftMoney = {
    quantity: draft.quantity,
    unitPrice: draft.unitPrice,
    discount: draft.discount,
    vatRate: draft.vatRate,
  };
  const draftSubtotal = saleSubtotal(draftMoney);
  const draftDiscount = saleDiscount(draftMoney);
  const draftVat = saleVat(draftMoney);
  const draftTotal = saleTotal(draftMoney);
  const draftBalance = saleBalance({ ...draftMoney, cashAmount: draft.cashAmount });
  const canSave = draft.quantity > 0 && draft.unitPrice > 0;

  function change(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setJustSaved(null);
  }

  function resetForm() {
    setDraft(freshDraft(defaultBranchId));
    setEditingId(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    const input: SaleInput = {
      cropId: crop.id,
      branchId: draft.branchId || defaultBranchId,
      quantity: draft.quantity,
      unitPrice: draft.unitPrice,
      discount: draft.discount,
      vatRate: draft.vatRate,
      cashAmount: draft.cashAmount,
      dateSold: draft.dateSold || todayIso(),
      customerName: draft.customerName.trim(),
      customerContact: draft.customerContact.trim(),
    };
    if (editingId) {
      onUpdateSale(editingId, input);
      resetForm();
      return;
    }
    const sale = onAddSale(input);
    setJustSaved(sale);
    setDraft(freshDraft(defaultBranchId));
  }

  function startEdit(sale: Sale) {
    setEditingId(sale.id);
    setJustSaved(null);
    setDraft({
      branchId: sale.branchId || defaultBranchId,
      quantity: sale.quantity,
      unitPrice: sale.unitPrice,
      discount: sale.discount,
      vatRate: sale.vatRate,
      cashAmount: sale.cashAmount,
      dateSold: sale.dateSold,
      customerName: sale.customerName,
      customerContact: sale.customerContact,
    });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="panel-heading">
          <span className="panel-emoji" aria-hidden="true">
            {crop.emoji}
          </span>
          <div>
            <h2 className="panel-title">Sales &amp; distribution</h2>
            <p className="panel-sub">Customers, payments and receipts for {crop.name}</p>
          </div>
        </div>
        <span className="chip">Revenue</span>
      </div>

      <div className="sales-summary">
        <div className="summary-stat">
          <span className="summary-label">Total sales</span>
          <span className="summary-value">{formatCurrency(totals.totalSales)}</span>
          <span className="summary-sub">
            {formatCount(totals.count)} {totals.count === 1 ? "sale" : "sales"} logged
          </span>
        </div>
        <div className="summary-stat">
          <span className="summary-label">Total cash</span>
          <span className="summary-value">{formatCurrency(totals.totalCash)}</span>
          <span className="summary-sub">Paid up front</span>
        </div>
        <div className="summary-stat summary-stat--credit">
          <span className="summary-label">Outstanding credit</span>
          <span className="summary-value">{formatCurrency(totals.totalCredit)}</span>
          <span className="summary-sub">Still owed by customers</span>
        </div>
      </div>

      <div className="entry-grid sales-grid">
        <article className="card">
          <div className="card-head">
            <h3>{editingId ? "Edit sale" : "Log a sale"}</h3>
            <span className="card-kicker">{editingId ? "Editing" : "New record"}</span>
          </div>

          <form className="stack-form" onSubmit={submit} ref={formRef}>
            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="sale-quantity">Boxes sold</label>
                </div>
                <NumberInput
                  id="sale-quantity"
                  value={draft.quantity}
                  onChange={(quantity) => change({ quantity })}
                  min={0}
                  max={999999}
                  ariaLabel="Boxes sold"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="sale-price">Cost per box</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="sale-price"
                  decimal
                  value={draft.unitPrice}
                  onChange={(unitPrice) => change({ unitPrice })}
                  min={0}
                  max={999999}
                  ariaLabel="Cost per box in cedis"
                />
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <div className="field-label">
                  <label htmlFor="sale-discount">Discount</label>
                  <span className="field-hint">GH₵</span>
                </div>
                <NumberInput
                  id="sale-discount"
                  decimal
                  value={draft.discount}
                  onChange={(discount) => change({ discount })}
                  min={0}
                  max={9999999}
                  ariaLabel="Discount in cedis"
                />
              </div>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="sale-vat">VAT rate</label>
                  <span className="field-hint">% only if charged</span>
                </div>
                <NumberInput
                  id="sale-vat"
                  decimal
                  value={draft.vatRate}
                  onChange={(vatRate) => change({ vatRate })}
                  min={0}
                  max={100}
                  ariaLabel="VAT rate in percent"
                />
              </div>
            </div>

            <div className="sale-breakdown">
              <div className="sale-breakdown-row">
                <span>
                  {formatCount(draft.quantity)} boxes × {formatCurrency(draft.unitPrice)}
                </span>
                <span>{formatCurrency(draftSubtotal)}</span>
              </div>
              <div className="sale-breakdown-row">
                <span>Discount</span>
                <span>− {formatCurrency(draftDiscount)}</span>
              </div>
              <div className="sale-breakdown-row">
                <span>VAT {draft.vatRate > 0 ? `(${draft.vatRate}% of ${formatCurrency(saleTaxable(draftMoney))})` : "not applied"}</span>
                <span>{draft.vatRate > 0 ? formatCurrency(draftVat) : "—"}</span>
              </div>
              <div className="sale-total-preview">
                <span>Invoice total</span>
                <span className="sale-total-preview-value">{formatCurrency(draftTotal)}</span>
              </div>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="sale-cash">Amount paid now</label>
                <span className="field-hint">Balance becomes credit</span>
              </div>
              <NumberInput
                id="sale-cash"
                decimal
                value={draft.cashAmount}
                onChange={(cashAmount) => change({ cashAmount })}
                min={0}
                max={9999999}
                ariaLabel="Amount paid now in cedis"
              />
            </div>

            <div className="sale-total-preview">
              <span>Credit balance</span>
              <span className="sale-total-preview-value">{formatCurrency(draftBalance)}</span>
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="sale-branch">Branch</label>
              </div>
              <select
                id="sale-branch"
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

            <div className="field">
              <div className="field-label">
                <label htmlFor="sale-date">Date sold</label>
              </div>
              <input
                id="sale-date"
                type="date"
                className="date-input"
                value={draft.dateSold}
                onChange={(event) => change({ dateSold: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="sale-customer">Customer name / business supplied</label>
              </div>
              <input
                id="sale-customer"
                type="text"
                className="text-input"
                value={draft.customerName}
                placeholder="e.g. Makola Fresh Market"
                onChange={(event) => change({ customerName: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="sale-contact">Contact number / info</label>
              </div>
              <input
                id="sale-contact"
                type="text"
                className="text-input"
                value={draft.customerContact}
                placeholder="e.g. 024 555 0198"
                onChange={(event) => change({ customerContact: event.target.value })}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={!canSave}
            >
              {editingId ? "Save changes" : "Save sale"}
            </button>

            {editingId ? (
              <button type="button" className="button-ghost" onClick={resetForm}>
                Cancel edit
              </button>
            ) : null}
          </form>

          {justSaved ? (
            <div className="save-note save-note--action">
              <span>✓ Sale saved as {receiptLabel(justSaved.receiptNumber)}.</span>
              <button
                type="button"
                className="save-note-button"
                onClick={() => onOpenReceipt(justSaved.id)}
              >
                Generate receipt →
              </button>
            </div>
          ) : (
            <p className="field-hint">
              {editingId
                ? "Saving updates this record and keeps its receipt number."
                : "A receipt number is assigned automatically when you save."}
            </p>
          )}
        </article>

        <FarmProfileCard farm={farm} onUpdateFarm={onUpdateFarm} title="Farm settings" />
      </div>

      <article className="card sales-ledger">
        <div className="card-head">
          <h3>Sales ledger</h3>
          <span className="card-kicker">
            {formatCount(totals.count)} {totals.count === 1 ? "record" : "records"}
          </span>
        </div>

        <div className="sales-table-wrap">
          <table className="sales-table">
            <thead>
              <tr>
                <th scope="col">Date sold</th>
                <th scope="col">Customer</th>
                <th scope="col" className="num">
                  Boxes
                </th>
                <th scope="col" className="num">
                  Cost / box
                </th>
                <th scope="col" className="num">
                  Discount
                </th>
                <th scope="col" className="num">
                  VAT
                </th>
                <th scope="col" className="num">
                  Total
                </th>
                <th scope="col">Payment</th>
                <th scope="col">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {ordered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="sales-empty">
                    No sales logged for {crop.name} yet. Save a sale to build the customer ledger.
                  </td>
                </tr>
              ) : (
                ordered.map((sale) => {
                  const status = paymentStatus(sale);
                  return (
                    <tr key={sale.id}>
                      <td className="sale-date">{formatPlantedDate(sale.dateSold)}</td>
                      <td>
                        <span className="sale-customer">
                          {formatCustomer(sale.customerName, sale.customerContact)}
                        </span>
                        <span className="sale-receipt-no">{receiptLabel(sale.receiptNumber)}</span>
                      </td>
                      <td className="num">{formatCount(sale.quantity)}</td>
                      <td className="num">{formatCurrency(sale.unitPrice)}</td>
                      <td className="num">
                        {sale.discount > 0 ? `− ${formatCurrency(sale.discount)}` : "—"}
                      </td>
                      <td className="num">{saleVat(sale) > 0 ? formatCurrency(saleVat(sale)) : "—"}</td>
                      <td className="num sale-total">{formatCurrency(saleTotal(sale))}</td>
                      <td>
                        <span className={`pay-pill pay-pill--${status}`}>
                          {paymentStatusLabel(status)}
                        </span>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="button-ghost button-ghost--small"
                            onClick={() => onOpenReceipt(sale.id)}
                          >
                            Receipt
                          </button>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => startEdit(sale)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="link-button link-button--danger"
                            onClick={() => onRemoveSale(sale.id)}
                            aria-label={`Delete sale ${receiptLabel(sale.receiptNumber)}`}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
