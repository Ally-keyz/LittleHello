import { describe, expect, it } from "vitest";
import {
  LIMITS,
  dedicationStepSchema,
  emailSchema,
  fieldErrors,
  giftDraftSchema,
  healthResponseSchema,
  replyTextSchema,
} from "../src/index.js";

describe("dedicationStepSchema", () => {
  const valid = {
    recipientName: "  Amina ",
    senderName: " Sam",
    dedication: "  For Amina — may your day feel bright.  ",
  };

  it("accepts and trims valid input", () => {
    const parsed = dedicationStepSchema.parse(valid);
    expect(parsed).toEqual({
      recipientName: "Amina",
      senderName: "Sam",
      dedication: "For Amina — may your day feel bright.",
    });
  });

  it("rejects empty names and a dedication longer than 80 characters", () => {
    const empty = dedicationStepSchema.safeParse({ recipientName: " ", senderName: "", dedication: "" });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      const errors = fieldErrors<"recipientName" | "senderName" | "dedication">(empty.error.issues);
      expect(errors.recipientName).toBe("Add the recipient’s name.");
      expect(errors.senderName).toBe("Add your name.");
      expect(errors.dedication).toBe("Add a line for them.");
    }

    const tooLong = dedicationStepSchema.safeParse({
      ...valid,
      dedication: "a".repeat(LIMITS.dedicationMax + 1),
    });
    expect(tooLong.success).toBe(false);
  });

  it("accepts exactly 80 characters", () => {
    expect(
      dedicationStepSchema.safeParse({ ...valid, dedication: "a".repeat(LIMITS.dedicationMax) }).success,
    ).toBe(true);
  });
});

describe("emailSchema", () => {
  it("trims, validates and lowercases a sender email", () => {
    expect(emailSchema.parse("  Sam@Example.COM ")).toBe("sam@example.com");
  });

  it.each(["", "not-an-email", "sam@", "sam@example", "@example.com"])(
    "rejects %s",
    (value) => {
      expect(emailSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("giftDraftSchema", () => {
  const valid = {
    occasion: "birthday",
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "A little something for you.",
    melodySlug: "placeholder-birthday-1",
    musicVolume: 0.35,
    voiceVolume: 1,
    plan: "FREE",
  };

  it("validates a complete draft", () => {
    expect(giftDraftSchema.parse(valid)).toMatchObject({ plan: "FREE", musicVolume: 0.35 });
  });

  it("rejects volumes outside 0..1 and unknown occasions/plans", () => {
    expect(giftDraftSchema.safeParse({ ...valid, musicVolume: 1.2 }).success).toBe(false);
    expect(giftDraftSchema.safeParse({ ...valid, voiceVolume: -0.1 }).success).toBe(false);
    expect(giftDraftSchema.safeParse({ ...valid, occasion: "new_year" }).success).toBe(false);
    expect(giftDraftSchema.safeParse({ ...valid, plan: "GOLD" }).success).toBe(false);
  });

  it("rejects unsafe melody references", () => {
    expect(giftDraftSchema.safeParse({ ...valid, melodySlug: "../etc/passwd" }).success).toBe(false);
  });
});

describe("replyTextSchema and healthResponseSchema", () => {
  it("validates reply text", () => {
    expect(replyTextSchema.parse("  Thank you  ")).toBe("Thank you");
    expect(replyTextSchema.safeParse("   ").success).toBe(false);
    expect(replyTextSchema.safeParse("a".repeat(LIMITS.replyTextMax + 1)).success).toBe(false);
  });

  it("validates health responses", () => {
    expect(
      healthResponseSchema.safeParse({
        status: "ok",
        service: "littlehello-api",
        version: "0.1.0",
        timestamp: new Date().toISOString(),
      }).success,
    ).toBe(true);
    expect(healthResponseSchema.safeParse({ status: "degraded" }).success).toBe(false);
  });
});
