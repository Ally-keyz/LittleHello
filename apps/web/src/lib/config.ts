import { DEFAULT_FULL_MOMENT_PRICE, type FullMomentPrice } from "@littlehello/shared";

function readPrice(): FullMomentPrice {
  const rawMinor = import.meta.env.VITE_FULL_MOMENT_PRICE_MINOR;
  const rawCurrency = import.meta.env.VITE_FULL_MOMENT_CURRENCY;
  const parsedMinor = rawMinor === undefined || rawMinor === "" ? NaN : Number(rawMinor);
  const amountMinor =
    Number.isInteger(parsedMinor) && parsedMinor >= 0
      ? parsedMinor
      : DEFAULT_FULL_MOMENT_PRICE.amountMinor;
  const currency =
    typeof rawCurrency === "string" && /^[A-Za-z]{3}$/.test(rawCurrency)
      ? rawCurrency.toUpperCase()
      : DEFAULT_FULL_MOMENT_PRICE.currency;
  return { amountMinor, currency };
}

/** Mock-mode display price. The real API price config replaces this in Phase 5. */
export const FULL_MOMENT_PRICE: FullMomentPrice = readPrice();

export const APP_ORIGIN_FALLBACK = "http://localhost:5173";
