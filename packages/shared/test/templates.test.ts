import { describe, expect, it } from "vitest";
import {
  GIFT_TEMPLATES,
  giftTemplateSchema,
  isGiftTemplate,
  resolveGiftTemplate,
} from "../src/templates.js";

describe("gift templates", () => {
  it("accepts all supported templates", () => {
    for (const id of GIFT_TEMPLATES) {
      expect(giftTemplateSchema.safeParse(id).success).toBe(true);
      expect(isGiftTemplate(id)).toBe(true);
      expect(resolveGiftTemplate(id)).toBe(id);
    }
  });

  it("rejects unknown template identifiers", () => {
    expect(giftTemplateSchema.safeParse("unknown_style").success).toBe(false);
    expect(isGiftTemplate("unknown_style")).toBe(false);
  });

  it("falls back to classic for legacy gifts without a template", () => {
    expect(resolveGiftTemplate(undefined)).toBe("classic");
    expect(resolveGiftTemplate(null)).toBe("classic");
    expect(resolveGiftTemplate("legacy-unknown")).toBe("classic");
  });
});
