import { useMemo, useState, type FormEvent } from "react";
import {
  PRO_TEMPLATES,
  TASK_SCOPE_LABELS,
  WEEKDAYS,
  describeSchedule,
  nextDueLabel,
  templateImported,
  type FarmTask,
  type TaskSchedule,
  type TaskScope,
} from "../taskManager";
import { todayIso } from "../types";
import NumberInput from "./NumberInput";

type Draft = {
  title: string;
  targetMetric: string;
  mode: "weekdays" | "interval" | "batch-age";
  days: number[];
  intervalDays: number;
  /** Chosen batch ages, kept as typed text so "7, 21" is easy to enter. */
  batchDays: string;
  startDate: string;
  time: string;
  message: string;
};

const emptyDraft = (): Draft => ({
  title: "",
  targetMetric: "",
  mode: "weekdays",
  days: [1, 2, 3, 4, 5],
  intervalDays: 7,
  batchDays: "7, 21",
  startDate: todayIso(),
  time: "07:00",
  message: "",
});

function draftFromTask(task: FarmTask): Draft {
  return {
    title: task.title,
    targetMetric: task.targetMetric,
    mode: task.schedule.mode,
    days: task.schedule.mode === "weekdays" ? task.schedule.days : [1, 2, 3, 4, 5],
    intervalDays: task.schedule.mode === "interval" ? task.schedule.intervalDays : 7,
    batchDays:
      task.schedule.mode === "batch-age" ? task.schedule.days.join(", ") : "7, 21",
    startDate:
      task.schedule.mode === "weekdays" ? todayIso() : task.schedule.startDate,
    time: task.time,
    message: task.message,
  };
}

/** "7, 21, 35" → [7, 21, 35]; anything that is not a whole number is dropped. */
function parseBatchDays(value: string): number[] {
  return [
    ...new Set(
      value
        .split(/[,\s]+/)
        .map((part) => Number(part))
        .filter((day) => Number.isFinite(day) && Number.isInteger(day) && day >= 0 && day <= 3650),
    ),
  ].sort((a, b) => a - b);
}

type Props = {
  /** The farm that is open; every task here belongs to it. */
  scope: TaskScope;
  tasks: FarmTask[];
  isProFarm: boolean;
  onAddTask: (input: Omit<FarmTask, "id" | "createdAt" | "active">) => void;
  onUpdateTask: (id: string, patch: Partial<FarmTask>) => void;
  onRemoveTask: (id: string) => void;
  onImportTemplate: (templateId: string) => void;
  onUnlockPro: (reason: string) => void;
  onClose: () => void;
};

/**
 * Create, read, update and delete every target and notification for the farm
 * that is currently open. The farm decides the scope, so there is no category
 * to pick; free farms get the full manager, and the old built-in schedules sit
 * in Pro Templates.
 */
export default function TaskManagerPanel({
  scope,
  tasks,
  isProFarm,
  onAddTask,
  onUpdateTask,
  onRemoveTask,
  onImportTemplate,
  onUnlockPro,
  onClose,
}: Props) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const scopeInfo = TASK_SCOPE_LABELS[scope];
  const scopedTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.scope === scope)
        .sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title)),
    [tasks, scope],
  );
  const scopedTemplates = useMemo(
    () => PRO_TEMPLATES.filter((template) => template.tasks.some((task) => task.scope === scope)),
    [scope],
  );

  function change(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setNotice("");
  }

  function reset() {
    setDraft(emptyDraft());
    setEditingId(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    let schedule: TaskSchedule;
    if (draft.mode === "weekdays") {
      schedule = { mode: "weekdays", days: draft.days };
    } else if (draft.mode === "batch-age") {
      schedule = {
        mode: "batch-age",
        days: parseBatchDays(draft.batchDays),
        startDate: draft.startDate || todayIso(),
      };
    } else {
      schedule = {
        mode: "interval",
        intervalDays: Math.max(1, Math.floor(draft.intervalDays)),
        startDate: draft.startDate || todayIso(),
      };
    }
    const payload = {
      scope,
      title,
      targetMetric: draft.targetMetric.trim(),
      schedule,
      time: /^\d{2}:\d{2}$/.test(draft.time) ? draft.time : "07:00",
      message: draft.message.trim(),
    };
    if (editingId) {
      onUpdateTask(editingId, payload);
      setNotice(`Saved “${title}”.`);
    } else {
      onAddTask(payload);
      setNotice(`Added “${title}” to ${scopeInfo.label}.`);
    }
    reset();
  }

  function startEdit(task: FarmTask) {
    setEditingId(task.id);
    setDraft(draftFromTask(task));
    setNotice("");
  }

  return (
    <div
      className="overlay-page"
      role="dialog"
      aria-modal="true"
      aria-label={`Targets and notifications for ${scopeInfo.label}`}
    >
      <div className="overlay-page-inner">
        <header className="overlay-head">
          <div>
            <p className="eyebrow">{scopeInfo.label} · free &amp; Pro</p>
            <h1>Target &amp; Notification Manager</h1>
            <p className="overlay-sub">
              Everything here belongs to {scopeInfo.label} — {scopeInfo.note.toLowerCase()}. Switch
              farms from the farm picker to manage another farm&apos;s targets.
            </p>
          </div>
          <button type="button" className="button-ghost" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="task-manager-grid">
          <form className="card stack-form" onSubmit={submit}>
            <div className="card-head">
              <h3>{editingId ? "Edit task" : "Add a target or notification"}</h3>
              {editingId ? (
                <button type="button" className="link-button" onClick={reset}>
                  Cancel edit
                </button>
              ) : null}
            </div>

            <p className="field-hint field-hint--block">
              Saving to <strong>{scopeInfo.label}</strong>. Other farms never see this task.
            </p>

            <div className="field">
              <div className="field-label">
                <label htmlFor="task-title">Task title</label>
              </div>
              <input
                id="task-title"
                type="text"
                className="text-input"
                value={draft.title}
                maxLength={80}
                placeholder="e.g. Check nutrient EC and pH"
                onChange={(event) => change({ title: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="task-metric">Target metric</label>
                <span className="field-hint">Optional</span>
              </div>
              <input
                id="task-metric"
                type="text"
                className="text-input"
                value={draft.targetMetric}
                maxLength={60}
                placeholder="e.g. 33 boxes / week · pH 5.8–6.2"
                onChange={(event) => change({ targetMetric: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label>Notification days</label>
              </div>
              <div className="task-mode-row" role="group" aria-label="Notification schedule type">
                <button
                  type="button"
                  className={`chip-button ${draft.mode === "weekdays" ? "chip-button--on" : ""}`}
                  onClick={() => change({ mode: "weekdays" })}
                >
                  Specific weekdays
                </button>
                <button
                  type="button"
                  className={`chip-button ${draft.mode === "interval" ? "chip-button--on" : ""}`}
                  onClick={() => change({ mode: "interval" })}
                >
                  Recurring interval
                </button>
                <button
                  type="button"
                  className={`chip-button ${draft.mode === "batch-age" ? "chip-button--on" : ""}`}
                  onClick={() => change({ mode: "batch-age" })}
                >
                  Days after batch start
                </button>
              </div>
              {draft.mode === "weekdays" ? (
                <div className="weekday-row">
                  {WEEKDAYS.map((weekday) => {
                    const on = draft.days.includes(weekday.day);
                    return (
                      <button
                        key={weekday.day}
                        type="button"
                        className={`weekday-chip ${on ? "weekday-chip--on" : ""}`}
                        aria-pressed={on}
                        title={weekday.label}
                        onClick={() =>
                          change({
                            days: on
                              ? draft.days.filter((day) => day !== weekday.day)
                              : [...draft.days, weekday.day],
                          })
                        }
                      >
                        {weekday.short}
                      </button>
                    );
                  })}
                </div>
              ) : draft.mode === "batch-age" ? (
                <>
                  <div className="field-row">
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="task-batch-days">Days after batch start</label>
                      </div>
                      <input
                        id="task-batch-days"
                        type="text"
                        className="text-input"
                        value={draft.batchDays}
                        placeholder="e.g. 7, 21, 35"
                        onChange={(event) => change({ batchDays: event.target.value })}
                      />
                    </div>
                    <div className="field">
                      <div className="field-label">
                        <label htmlFor="task-batch-start">Batch start</label>
                      </div>
                      <input
                        id="task-batch-start"
                        type="date"
                        className="date-input"
                        value={draft.startDate}
                        onChange={(event) => change({ startDate: event.target.value })}
                      />
                    </div>
                  </div>
                  <p className="field-hint field-hint--block">
                    Reminders fire on exactly those ages of the batch — day 7 is a week after the
                    start date, day 21 is three weeks after it.
                    {parseBatchDays(draft.batchDays).length > 0
                      ? ` Currently: ${describeSchedule({
                          mode: "batch-age",
                          days: parseBatchDays(draft.batchDays),
                          startDate: draft.startDate,
                        })}.`
                      : ""}
                  </p>
                </>
              ) : (
                <div className="field-row">
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="task-interval">Every</label>
                      <span className="field-hint">days</span>
                    </div>
                    <NumberInput
                      id="task-interval"
                      value={draft.intervalDays}
                      min={1}
                      max={365}
                      ariaLabel="Recurring interval in days"
                      onChange={(intervalDays) => change({ intervalDays })}
                    />
                  </div>
                  <div className="field">
                    <div className="field-label">
                      <label htmlFor="task-interval-start">Starting</label>
                    </div>
                    <input
                      id="task-interval-start"
                      type="date"
                      className="date-input"
                      value={draft.startDate}
                      onChange={(event) => change({ startDate: event.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="task-time">Notification time</label>
              </div>
              <input
                id="task-time"
                type="time"
                className="date-input"
                value={draft.time}
                onChange={(event) => change({ time: event.target.value })}
              />
            </div>

            <div className="field">
              <div className="field-label">
                <label htmlFor="task-message">Custom notification message</label>
              </div>
              <textarea
                id="task-message"
                className="text-input text-area"
                rows={3}
                maxLength={240}
                value={draft.message}
                placeholder="What should the reminder say?"
                onChange={(event) => change({ message: event.target.value })}
              />
            </div>

            <button
              type="submit"
              className="button-primary button-primary--block"
              disabled={
                !draft.title.trim() ||
                (draft.mode === "weekdays" && draft.days.length === 0) ||
                (draft.mode === "batch-age" && parseBatchDays(draft.batchDays).length === 0)
              }
            >
              {editingId ? "Save changes" : "Add to my schedule"}
            </button>
            {notice ? <p className="save-note">{notice}</p> : null}
          </form>

          <div className="task-manager-list">
            {scopedTasks.length === 0 ? (
              <p className="log-empty">
                No targets yet for {scopeInfo.label}. Add one on the left, or import a Pro template
                below.
              </p>
            ) : (
              <section className="card" aria-label={`${scopeInfo.label} tasks`}>
                <div className="card-head">
                  <h3>{scopeInfo.label}</h3>
                  <span className="card-kicker">
                    {scopedTasks.length} {scopedTasks.length === 1 ? "task" : "tasks"}
                  </span>
                </div>
                <ul className="task-list">
                  {scopedTasks.map((task) => (
                    <li key={task.id} className={`task-item ${task.active ? "" : "task-item--paused"}`}>
                      <div className="task-item-main">
                        <strong>{task.title}</strong>
                        <span className="task-item-meta">
                          {describeSchedule(task.schedule)} · {task.time} · Next:{" "}
                          {nextDueLabel(task)}
                          {task.targetMetric ? ` · Target ${task.targetMetric}` : ""}
                        </span>
                        {task.message ? (
                          <span className="task-item-message">{task.message}</span>
                        ) : null}
                      </div>
                      <div className="task-item-actions">
                        <button type="button" className="link-button" onClick={() => startEdit(task)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => onUpdateTask(task.id, { active: !task.active })}
                        >
                          {task.active ? "Pause" : "Resume"}
                        </button>
                        <button
                          type="button"
                          className="link-button link-button--danger"
                          onClick={() => onRemoveTask(task.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>

        {scopedTemplates.length > 0 ? (
          <section className="pro-templates" aria-label="Pro templates">
            <div className="market-section-head">
              <h2>Pro Templates · {scopeInfo.label}</h2>
              <span className="chip">{isProFarm ? "Unlocked" : "Locked on Free"}</span>
            </div>
            <p className="field-hint">
              Ready-made {scopeInfo.label.toLowerCase()} schedules. They are not active until you
              import them, and imported tasks can be edited or deleted here.
            </p>
            <div className="pro-template-grid">
              {scopedTemplates.map((template) => {
                const imported = templateImported(tasks, template.id);
                return (
                  <article key={template.id} className="pro-template-card">
                    <div className="pro-template-head">
                      <span className="pro-template-icon" aria-hidden="true">
                        {template.icon}
                      </span>
                      <div>
                        <h3>{template.name}</h3>
                        <span className="field-hint">
                          {template.tasks.length} {template.tasks.length === 1 ? "task" : "tasks"}
                        </span>
                      </div>
                      {!isProFarm ? <span className="pro-lock-badge">PRO</span> : null}
                    </div>
                    <p className="market-copy">{template.description}</p>
                    <ul className="pro-template-preview">
                      {template.tasks.slice(0, 4).map((task) => (
                        <li key={task.title}>{task.title}</li>
                      ))}
                      {template.tasks.length > 4 ? (
                        <li>+ {template.tasks.length - 4} more reminders</li>
                      ) : null}
                    </ul>
                    {isProFarm ? (
                      imported ? (
                        <span className="pro-imported">✓ Imported to your schedule</span>
                      ) : (
                        <button
                          type="button"
                          className="button-primary button-primary--block"
                          onClick={() => onImportTemplate(template.id)}
                        >
                          Import to My Schedule
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        className="button-primary button-primary--block"
                        onClick={() => onUnlockPro(`${template.name} and every Pro tool`)}
                      >
                        Unlock Pro Forever (One-Time Payment)
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
