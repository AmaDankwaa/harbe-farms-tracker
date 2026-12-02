/**
 * Freemium, monetization and the master farm exemption.
 *
 * isProFarm is one workspace flag (default false). It is unlocked by the
 * Harbe master farm, by the owner's secret Master PIN, or by the one-time
 * Google Play purchase. Listings for the public Supplies & Market tab are
 * plain workspace data so the owner can manage them without code.
 */

import { newId } from "./types";

/** Google Play Billing product for the one-time Pro unlock. */
export const PRO_PRODUCT_ID = "harbe_pro_templates";

/** The one-time purchase price label shown in the app. */
export const PRO_PRICE_LABEL = "GH₵ 49 one-time";

/**
 * Secret owner PIN. It can be overridden per deployment with VITE_MASTER_OWNER_PIN
 * so the real code never has to live in source control.
 */
export const MASTER_OWNER_PIN = (
  import.meta.env.VITE_MASTER_OWNER_PIN ?? "HARBE-MASTER-2026"
).trim();

/** Farm names treated as the master Harbe workspace (comma-separated env list). */
const MASTER_FARM_MATCHERS: string[] = String(
  import.meta.env.VITE_MASTER_FARM_NAMES ?? "harbe",
)
  .split(",")
  .map((entry: string) => entry.trim().toLowerCase())
  .filter((entry: string) => entry.length > 0);

export const MASTER_FARM_LABEL = "Harbe Farms";

/**
 * Recognises the master farm's name. This only seeds the master exemption once,
 * for a workspace that has never recorded it; the app reads the persisted
 * `masterFarm` flag after that, so renaming a farm can neither grant nor remove
 * the exemption.
 */
export function isMasterFarmName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  return MASTER_FARM_MATCHERS.some((matcher) => normalized.includes(matcher));
}

export function canUnlockWithMasterPin(pin: string): boolean {
  return MASTER_OWNER_PIN.length > 0 && pin.trim() === MASTER_OWNER_PIN;
}

/* Marketplace ------------------------------------------------------------- */

export type MarketListingKind = "input" | "sponsor" | "buyer";

export const MARKET_TABS: { id: MarketListingKind; label: string; adminLabel: string }[] = [
  { id: "input", label: "Recommended Inputs", adminLabel: "Affiliate Farm Inputs" },
  { id: "sponsor", label: "Suppliers & Sponsors", adminLabel: "Featured Agro-Sponsors" },
  { id: "buyer", label: "Off-Taker Buyer Board", adminLabel: "Bulk Buyers / Off-Takers" },
];

export type MarketListing = {
  id: string;
  kind: MarketListingKind;
  active: boolean;
  /** Business, product or buyer name. */
  title: string;
  category: string;
  description: string;
  promoCode: string;
  /** External order link, WhatsApp number or website. */
  orderLink: string;
  phone: string;
  imageUrl: string;
  region: string;
  crop: string;
  weeklyQuantity: string;
  createdAt: string;
  /** Changes on every edit so a stale device cannot overwrite a newer listing. */
  updatedAt: string;
};

export function emptyListing(kind: MarketListingKind): MarketListing {
  return {
    id: newId("listing"),
    kind,
    active: true,
    title: "",
    category: "",
    description: "",
    promoCode: "",
    orderLink: "",
    phone: "",
    imageUrl: "",
    region: "",
    crop: "",
    weeklyQuantity: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseMarketListings(value: unknown): MarketListing[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry): MarketListing[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const raw = entry as Record<string, unknown>;
    const title = text(raw.title);
    if (!title) return [];
    const id = text(raw.id) || newId("listing");
    if (seen.has(id)) return [];
    seen.add(id);
    const kind: MarketListingKind =
      raw.kind === "sponsor" || raw.kind === "buyer" ? raw.kind : "input";
    return [
      {
        id,
        kind,
        active: raw.active !== false,
        title,
        category: text(raw.category),
        description: text(raw.description),
        promoCode: text(raw.promoCode),
        orderLink: text(raw.orderLink),
        phone: text(raw.phone),
        imageUrl: text(raw.imageUrl),
        region: text(raw.region),
        crop: text(raw.crop),
        weeklyQuantity: text(raw.weeklyQuantity),
        createdAt: text(raw.createdAt) || new Date().toISOString(),
        updatedAt:
          text(raw.updatedAt) || text(raw.createdAt) || new Date().toISOString(),
      },
    ];
  });
}

/** Digits only, with Ghana's 233 country code, for wa.me links. */
export function whatsappHref(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  const number = digits.length === 10 && digits.startsWith("0") ? `233${digits.slice(1)}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/**
 * Google Play Billing bridge. A native shell can expose
 * window.HarbeBilling.purchase(productId); in a browser there is no billing,
 * so the call reports that instead of pretending a purchase happened.
 */
type BillingBridge = {
  purchase?: (productId: string) => Promise<{ purchased: boolean; token?: string }>;
  restore?: (productId: string) => Promise<{ purchased: boolean; token?: string }>;
};

function bridge(): BillingBridge | null {
  const candidate = (window as unknown as { HarbeBilling?: BillingBridge }).HarbeBilling;
  return candidate ?? null;
}

export type PurchaseResult =
  | { status: "purchased"; token?: string }
  | { status: "unavailable"; message: string }
  | { status: "cancelled"; message: string };

export async function purchaseProTemplates(): Promise<PurchaseResult> {
  const billing = bridge();
  if (!billing?.purchase) {
    return {
      status: "unavailable",
      message:
        "Google Play Billing is only available in the installed Android app. Use the owner Master PIN, or finish this purchase from the Play Store build.",
    };
  }
  try {
    const result = await billing.purchase(PRO_PRODUCT_ID);
    return result.purchased
      ? { status: "purchased", token: result.token }
      : { status: "cancelled", message: "Purchase was not completed." };
  } catch {
    return { status: "cancelled", message: "Purchase was cancelled." };
  }
}

export async function restoreProPurchase(): Promise<PurchaseResult> {
  const billing = bridge();
  if (!billing?.restore) {
    return {
      status: "unavailable",
      message: "Restore is only available in the installed Android app.",
    };
  }
  try {
    const result = await billing.restore(PRO_PRODUCT_ID);
    return result.purchased
      ? { status: "purchased", token: result.token }
      : { status: "cancelled", message: "No previous Pro purchase was found on this account." };
  } catch {
    return { status: "cancelled", message: "Restore could not be completed." };
  }
}
