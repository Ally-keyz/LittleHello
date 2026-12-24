import { LIMITS } from "./limits.js";

export const PLANS = ["FREE", "FULL_MOMENT"] as const;
export type Plan = (typeof PLANS)[number];

export const PLAN_NAMES: Record<Plan, string> = {
  FREE: "Free",
  FULL_MOMENT: "Full moment",
};

export function storageDaysForPlan(plan: Plan): number {
  return plan === "FULL_MOMENT" ? LIMITS.fullMomentStorageDays : LIMITS.freeStorageDays;
}

/**
 * Replies are free for everyone for now, until the payment provider (Stripe)
 * is connected. Keep the helper so gating can return in one place later.
 */
export function canSenderSeeReplies(plan: Plan): boolean {
  return plan === "FREE" || plan === "FULL_MOMENT";
}

export function showsBranding(plan: Plan): boolean {
  return plan === "FREE";
}

/**
 * Plain-language plan comparison. Keep this copy honest and free of dark
 * patterns: what is locked on Free is stated on the card itself.
 */
export const PLAN_COMPARISON = [
  {
    label: "Voice gift with melody",
    free: "Included",
    full: "Included",
  },
  {
    label: "LittleHello branding",
    free: "Shown",
    full: "Removed",
  },
  {
    label: "They can reply or react",
    free: "Included",
    full: "Included",
  },
  {
    label: "You see when it is opened",
    free: "Included",
    full: "Included",
  },
  {
    label: "You hear and read their reply",
    free: "Included",
    full: "Included",
  },
  {
    label: "Gift and audio kept for",
    free: `${LIMITS.freeStorageDays} days`,
    full: "1 year",
  },
] as const;

export interface FullMomentPrice {
  amountMinor: number;
  currency: string;
}

export const DEFAULT_FULL_MOMENT_PRICE: FullMomentPrice = {
  amountMinor: 300,
  currency: "USD",
};

export function formatPrice(price: FullMomentPrice, locale = "en-US"): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: price.currency,
      maximumFractionDigits: price.amountMinor % 100 === 0 ? 0 : 2,
    }).format(price.amountMinor / 100);
  } catch {
    return `${(price.amountMinor / 100).toFixed(2)} ${price.currency}`;
  }
}
