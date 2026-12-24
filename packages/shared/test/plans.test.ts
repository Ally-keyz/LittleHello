import { describe, expect, it } from "vitest";
import {
  DEFAULT_FULL_MOMENT_PRICE,
  canSenderSeeReplies,
  formatPrice,
  showsBranding,
  storageDaysForPlan,
} from "../src/index.js";

describe("plans", () => {
  it("maps each plan to its storage lifetime", () => {
    expect(storageDaysForPlan("FREE")).toBe(30);
    expect(storageDaysForPlan("FULL_MOMENT")).toBe(365);
  });

  it("includes replies on both plans for now and removes branding on Full moment", () => {
    expect(canSenderSeeReplies("FREE")).toBe(true);
    expect(canSenderSeeReplies("FULL_MOMENT")).toBe(true);
    expect(showsBranding("FREE")).toBe(true);
    expect(showsBranding("FULL_MOMENT")).toBe(false);
  });

  it("formats the configurable Full moment price", () => {
    expect(formatPrice(DEFAULT_FULL_MOMENT_PRICE)).toBe("$3");
    expect(formatPrice({ amountMinor: 450, currency: "EUR" }, "en-IE")).toContain("4.50");
    expect(formatPrice({ amountMinor: 300, currency: "USD" }, "en-US")).toBe("$3");
  });
});
