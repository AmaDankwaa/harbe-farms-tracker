import { useState, type FormEvent } from "react";
import type { Branch } from "../types";

type Props = {
  branches: Branch[];
  activeBranchId: string | null;
  entryCounts: Record<string, number>;
  onSwitch: (id: string | null) => void;
  onAddBranch: (name: string) => void;
  onRemoveBranch: (id: string) => void;
};

/**
 * Admin switchboard: view every branch together, or one branch at a time.
 * New branches can be added here as they start sending entries in.
 */
export default function BranchSwitcher({
  branches,
  activeBranchId,
  entryCounts,
  onSwitch,
  onAddBranch,
  onRemoveBranch,
}: Props) {
  const [draft, setDraft] = useState("");
  const activeBranch = branches.find((branch) => branch.id === activeBranchId) ?? null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draft.trim();
    if (!name) return;
    onAddBranch(name);
    setDraft("");
  }

  return (
    <section className="branch-bar">
      <div className="branch-bar-main">
        <div className="branch-bar-label">
          <p className="section-label">Business branch</p>
          <p className="branch-hint">
            {activeBranch
              ? `Showing ${activeBranch.name} only — sales, receipts and expenses are filtered.`
              : "Overall view — every branch combined."}
          </p>
        </div>

        <div className="branch-chips" role="group" aria-label="Switch business branch">
          <button
            type="button"
            className={`branch-chip ${activeBranchId === null ? "branch-chip--active" : ""}`}
            aria-pressed={activeBranchId === null}
            onClick={() => onSwitch(null)}
          >
            All branches
            <span className="branch-chip-tag">overall</span>
          </button>
          {branches.map((branch) => {
            const selected = branch.id === activeBranchId;
            return (
              <span
                key={branch.id}
                className={`branch-chip-wrap ${selected ? "branch-chip-wrap--active" : ""}`}
              >
                <button
                  type="button"
                  className="branch-chip-button"
                  aria-pressed={selected}
                  onClick={() => onSwitch(branch.id)}
                >
                  {branch.name}
                  <span className="branch-chip-count">{entryCounts[branch.id] ?? 0}</span>
                </button>
                {branches.length > 1 ? (
                  <button
                    type="button"
                    className="branch-chip-remove"
                    aria-label={`Remove ${branch.name}`}
                    title={`Remove ${branch.name}`}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove ${branch.name}? Its sales and expenses move to the first remaining branch.`,
                        )
                      ) {
                        onRemoveBranch(branch.id);
                      }
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </span>
            );
          })}
        </div>
      </div>

      <form className="branch-add" onSubmit={submit}>
        <input
          type="text"
          className="text-input"
          value={draft}
          maxLength={40}
          placeholder="Add a branch…"
          aria-label="New branch name"
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="button-ghost button-ghost--small" disabled={!draft.trim()}>
          Add branch
        </button>
      </form>
    </section>
  );
}
