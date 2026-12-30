import { describe, expect, it } from "vitest";
import { LIMITS } from "../src/limits.js";
import {
  createGroupSchema,
  groupContributionMetadataSchema,
  reorderGroupContributionsSchema,
  updateGroupSchema,
} from "../src/group.js";

const validDeadline = () =>
  new Date(Date.now() + 2 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z");

const validGroup = () => ({
  occasion: "birthday",
  recipientName: "Amina",
  senderName: "Sam",
  dedication: "A surprise from all of us",
  invitationDeadline: validDeadline(),
  maxContributors: 6,
});

describe("group surprise schemas", () => {
  it("accepts a valid group configuration and defaults", () => {
    const result = createGroupSchema.safeParse(validGroup());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.requirePin).toBeUndefined();
      expect(result.data.melodySlug).toBeUndefined();
    }
  });

  it("rejects deadlines in the past, too soon or too far out", () => {
    expect(
      createGroupSchema.safeParse({ ...validGroup(), invitationDeadline: "2020-01-01T00:00:00Z" })
        .success,
    ).toBe(false);
    expect(
      createGroupSchema.safeParse({
        ...validGroup(),
        invitationDeadline: new Date(Date.now() + 60_000).toISOString(),
      }).success,
    ).toBe(false);
    expect(
      createGroupSchema.safeParse({
        ...validGroup(),
        invitationDeadline: new Date(Date.now() + 60 * 86_400_000).toISOString(),
      }).success,
    ).toBe(false);
  });

  it("bounds maxContributors", () => {
    expect(
      createGroupSchema.safeParse({ ...validGroup(), maxContributors: LIMITS.groupMinContributors - 1 })
        .success,
    ).toBe(false);
    expect(
      createGroupSchema.safeParse({ ...validGroup(), maxContributors: LIMITS.groupMaxContributors + 1 })
        .success,
    ).toBe(false);
    expect(
      createGroupSchema.safeParse({ ...validGroup(), maxContributors: LIMITS.groupMaxContributors })
        .success,
    ).toBe(true);
  });

  it("validates contributions and reorder lists", () => {
    expect(
      groupContributionMetadataSchema.safeParse({
        displayName: "  Jo  ",
        dedication: "Happy day!",
        audioDurationMs: 4200,
      }),
    ).toMatchObject({
      success: true,
      data: { displayName: "Jo", dedication: "Happy day!", audioDurationMs: 4200 },
    });
    expect(
      groupContributionMetadataSchema.safeParse({
        displayName: "",
        audioDurationMs: 1000,
      }).success,
    ).toBe(false);
    expect(
      groupContributionMetadataSchema.safeParse({
        displayName: "Jo",
        audioDurationMs: LIMITS.groupContributionSecondsMax * 1000 + 5000,
      }).success,
    ).toBe(false);
    expect(reorderGroupContributionsSchema.safeParse({ contributionIds: [] }).success).toBe(false);
    expect(
      reorderGroupContributionsSchema.safeParse({ contributionIds: ["a", "b"] }).success,
    ).toBe(true);
  });

  it("requires at least one editable field on update", () => {
    expect(updateGroupSchema.safeParse({}).success).toBe(false);
    expect(updateGroupSchema.safeParse({ maxContributors: 4 }).success).toBe(true);
  });
});
