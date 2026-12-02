import { useEffect, useRef, useState, type FormEvent } from "react";

/**
 * A small built-in help assistant for the farm app. It answers from a written
 * topic list — no network call, no account and no API key — so it also works
 * offline, on the sign-in screen and inside the installed app.
 */

type Topic = {
  id: string;
  /** The question chip shown to the person. */
  label: string;
  /** Words that point at this topic; longer phrases count for more. */
  keywords: string[];
  answer: string;
};

const TOPICS: Topic[] = [
  {
    id: "sign-in",
    label: "What details do I sign in with?",
    keywords: [
      "sign in",
      "signin",
      "log in",
      "login",
      "password",
      "username",
      "credentials",
      "details",
      "cant get in",
      "can't get in",
      "locked out",
    ],
    answer:
      "Sign in with the username you chose when this farm was set up, plus your password. A staff member who joined with a join code signs in with their phone number instead.\n\nThe Owner Master PIN is not a sign-in — it unlocks Pro and owner recovery. If you are the owner and no password works, open “Sign in” → “Recover access with the Master PIN”, enter the PIN, then choose the owner username and a new password.",
  },
  {
    id: "first-farm",
    label: "How do I create the farm?",
    keywords: [
      "create farm",
      "new farm",
      "setup",
      "set up",
      "first time",
      "founder",
      "owner account",
      "no account",
    ],
    answer:
      "On a brand-new installation the app opens “Create a New Farm”: enter the owner's full name, a username and a password of at least 8 characters. That first account is the admin.\n\nOnce a farm exists, “Create a New Farm” cannot be used again — new people join with a single-use code from the owner. If the app asks you to sign in and you never made an account, use owner recovery with the Master PIN.",
  },
  {
    id: "join",
    label: "How does a staff member join?",
    keywords: [
      "join",
      "join code",
      "invite",
      "staff join",
      "new staff",
      "add staff",
      "employee",
      "worker",
      "temporary password",
    ],
    answer:
      "The owner creates a join code under Salaries & team → App sign-ins (or Team & access on the poultry and fish farms). Send the person their code.\n\nThey open the app, tap “Join Existing Farm”, enter the phone number the owner saved for them, the code (for example FRM-8492) and a password of their own. A code works once. If it has been used, ask the owner for a new one.",
  },
  {
    id: "offline",
    label: "Does it work without internet?",
    keywords: [
      "offline",
      "no network",
      "no internet",
      "signal",
      "sync",
      "syncing",
      "backup",
      "lost data",
      "save",
    ],
    answer:
      "Yes. Everything you record is saved on the device first, so planting, sales and expenses keep working with no signal.\n\nWhen the signal returns, tap Sync. The app merges this device's records with the team copy on the server, so two phones can capture the same day without overwriting each other. The sync bar shows the last successful sync and any records still waiting.",
  },
  {
    id: "grow",
    label: "How do I record planting and harvest?",
    keywords: [
      "plant",
      "planting",
      "production",
      "grow",
      "harvest",
      "crop",
      "seedling",
      "loss",
      "damaged",
      "yield",
    ],
    answer:
      "Open Grow → Production. Add a planting entry with the crop, branch, date and quantity; record losses or discards on the same crop so the harvest figures stay honest.\n\nHome shows the running totals, and Targets & To-Do compares what you planned with what has actually been harvested.",
  },
  {
    id: "sales",
    label: "How do I record a sale or credit?",
    keywords: [
      "sale",
      "sell",
      "sales",
      "customer",
      "credit",
      "debt",
      "part payment",
      "receipt",
      "invoice",
      "statement",
    ],
    answer:
      "Open Sales & distribution, choose the crop and customer, and enter quantity, price and how much was paid. Anything unpaid becomes credit.\n\nCredit & follow-up lists who still owes you and lets you receive part payments. A customer's receipts and statements can be opened from there; branded PDF receipts and statements are part of Pro.",
  },
  {
    id: "expenses",
    label: "Where do expenses and wallets go?",
    keywords: [
      "expense",
      "spend",
      "cost",
      "wallet",
      "cash",
      "momo",
      "mobile money",
      "bank",
      "investment",
      "asset",
    ],
    answer:
      "Use Expenses & wallets for nutrient solution, packaging, fuel and any other cost. Pick the wallet the money left (cash, mobile money, bank) so each wallet's balance stays correct.\n\nThe dashboard totals income and expenses per branch, so you can see which branch is actually profitable.",
  },
  {
    id: "team",
    label: "How do salaries, roles and permissions work?",
    keywords: [
      "salary",
      "salaries",
      "payroll",
      "payslip",
      "wage",
      "bonus",
      "permission",
      "role",
      "job title",
      "promotion",
      "team",
    ],
    answer:
      "Salaries & team holds staff records: job title, monthly salary, branch and the features that person may open. Promotions and salary changes are dated, so a payslip for an earlier month still uses the salary that applied then.\n\nFrom there you can also open App sign-ins to create logins, reset a forgotten password, or remove someone's access. Staff payslips are free to download; the payroll sheet asks for one short video ad per download.",
  },
  {
    id: "poultry",
    label: "How do I run the poultry farm?",
    keywords: [
      "poultry",
      "chicken",
      "bird",
      "egg",
      "crate",
      "flock",
      "mortality",
      "layers",
      "broiler",
    ],
    answer:
      "Switch farm → Poultry. Daily tasks lists what is due for the flock; Sales records eggs, birds and crates; Mortality & damaged eggs keeps the flock count right; Expenses and Investments & loans track the money.\n\nAnalysis compares feed cost, egg output and revenue so you can see whether the flock is paying for itself.",
  },
  {
    id: "fish",
    label: "How does the fish farm work?",
    keywords: ["fish", "tilapia", "hatchery", "grow-out", "grow out", "fingerling", "pond", "catfish"],
    answer:
      "Switch farm → Fish farm. Hatchery tracks egg and fingerling batches; Grow-out tracks stocking, feeding and expected harvest; Sales & credit records sales and part payments; Expenses keeps the cost side.\n\nEach batch shows its own timeline and notifications, so you know what is due next.",
  },
  {
    id: "reports",
    label: "Why is a video ad shown before a PDF?",
    keywords: [
      "report",
      "pdf",
      "download",
      "ad",
      "ads",
      "video",
      "print",
      "export",
      "monetise",
      "monetize",
      "pay",
      "payment",
    ],
    answer:
      "Farm reports are free. A detailed farm report, poultry report or payroll sheet shows one short rewarded video before the download starts — there is no payment for any report.\n\nThe totals on screen are always free to read. Pro removes the ads, unlocks task templates, branded PDF receipts and statements, and the shareable Box Pickup portal.",
  },
  {
    id: "pro",
    label: "What does Pro include?",
    keywords: [
      "pro",
      "premium",
      "upgrade",
      "unlock",
      "master pin",
      "purchase",
      "play store",
      "subscription",
    ],
    answer:
      "Pro is a one-time unlock that removes ads and adds task templates, branded PDF receipts and statements, and the shareable Box Pickup portal.\n\nThe owner can also unlock it with the Owner Master PIN under Settings. Google Play Billing only works in the installed Android app; in a browser, use the Master PIN.",
  },
  {
    id: "tasks",
    label: "How do tasks and targets work?",
    keywords: ["task", "to-do", "todo", "target", "plan", "reminder", "template", "assign"],
    answer:
      "Targets & To-Do sets the production and sales figures you are aiming for, then tracks the gap to them. Each target can carry the tasks that get you there.\n\nTasks can be added by hand or imported from a Pro template, and the staff dashboard shows each person the tasks that are theirs with a check-in button.",
  },
  {
    id: "pickups",
    label: "What is the Box Pickup portal?",
    keywords: ["box", "pickup", "pick-up", "supplier", "facility", "crate return", "portal"],
    answer:
      "Box Pickup is a public page a supplier can open without signing in. They enter the facility name and how many boxes are ready.\n\nInside the app, Dashboard shows pending pickups; marking one collected adds those boxes back into box inventory. Sharing the portal link is part of Pro.",
  },
  {
    id: "market",
    label: "What is Supplies & Market?",
    keywords: ["market", "supplies", "listing", "buyer", "sponsor", "input", "supplier listing"],
    answer:
      "Supplies & Market holds three boards: recommended farm inputs, featured agro-sponsors, and bulk buyers/off-takers. Each listing can carry contact details, a promo code and an order link.\n\nThe owner manages the listings from Settings, so buyers and suppliers can be updated without a new app release.",
  },
  {
    id: "switch",
    label: "How do I switch between farms?",
    keywords: ["switch", "farm picker", "module", "hydroponics", "branch", "change farm"],
    answer:
      "Use Switch farm in the sidebar (or the farm picker on first opening) to move between Hydroponics, Poultry and the Fish farm. Branches are switched inside Hydroponics with the branch selector.\n\nWhat you see depends on your role: an admin opens every farm, while staff only see the tools their permissions allow.",
  },
  {
    id: "reset",
    label: "Someone forgot their password",
    keywords: ["forgot", "reset password", "password reset", "cant login", "can't login", "no access"],
    answer:
      "An admin can reset any other person's password under Salaries & team → App sign-ins: choose the account, set a temporary password and give it to them. They choose their own password the next time they sign in.\n\nIf the only admin is locked out, use “Recover access with the Master PIN” on the sign-in screen.",
  },
];

const GREETING =
  "Hi, I'm the Harbe Help bot. Ask me how any part of the app works — signing in, syncing offline, sales, salaries, poultry, fish, reports or Pro. You can also tap a question below.";

/** Chips shown under the header, chosen because they are asked most often. */
const QUICK_IDS = ["sign-in", "offline", "reports", "join", "poultry", "team"];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Best topic for a question, or null when nothing matches well enough. */
function matchTopic(question: string): Topic | null {
  const text = normalize(question);
  if (!text) return null;
  let best: Topic | null = null;
  let bestScore = 0;
  for (const topic of TOPICS) {
    let score = 0;
    for (const keyword of topic.keywords) {
      const term = normalize(keyword);
      if (!term) continue;
      if (text === term) score += term.length * 3;
      else if (text.includes(term)) score += term.length;
    }
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

type Message = { id: number; from: "bot" | "user"; text: string };

export default function HelpBot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, from: "bot", text: GREETING },
  ]);
  const nextId = useRef(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const quickTopics = QUICK_IDS.map((id) => TOPICS.find((topic) => topic.id === id)).filter(
    (topic): topic is Topic => Boolean(topic),
  );

  useEffect(() => {
    if (!open) return;
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function reply(question: string) {
    const trimmed = question.trim();
    if (!trimmed) return;
    const topic = matchTopic(trimmed);
    const answer = topic
      ? topic.answer
      : "I don't have a written answer for that yet. Try asking about signing in, joining with a code, syncing offline, planting, sales, credit, expenses, salaries, poultry, fish, reports, Pro, tasks or box pickups — or ask your farm admin.";
    setMessages((current) => [
      ...current,
      { id: nextId.current++, from: "user", text: trimmed },
      { id: nextId.current++, from: "bot", text: answer },
    ]);
    setInput("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    reply(input);
  }

  return (
    <>
      <button
        type="button"
        className="helpbot-fab"
        aria-label={open ? "Close help" : "Open help"}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true">{open ? "×" : "?"}</span>
        <span className="helpbot-fab-label">{open ? "Close" : "Help"}</span>
      </button>

      {open ? (
        <section className="helpbot-panel" role="dialog" aria-modal="false" aria-labelledby="helpbot-title">
          <header className="helpbot-head">
            <div>
              <h2 id="helpbot-title">Harbe Help</h2>
              <p>How the app and its features work</p>
            </div>
            <button
              type="button"
              className="helpbot-close"
              aria-label="Close help"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </header>

          <div className="helpbot-log" ref={scrollRef} aria-live="polite">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`helpbot-message helpbot-message--${message.from}`}
              >
                {message.text}
              </div>
            ))}
          </div>

          <div className="helpbot-quick">
            {quickTopics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className="helpbot-chip"
                onClick={() => reply(topic.label)}
              >
                {topic.label}
              </button>
            ))}
          </div>

          <form className="helpbot-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="helpbot-input">
              Ask a question about the app
            </label>
            <input
              id="helpbot-input"
              ref={inputRef}
              className="text-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask how something works…"
              autoComplete="off"
            />
            <button type="submit" className="button-primary" disabled={!input.trim()}>
              Ask
            </button>
          </form>
        </section>
      ) : null}
    </>
  );
}
