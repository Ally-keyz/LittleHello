import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../audio/sampleVoice.js", () => ({
  loadSampleVoice: vi.fn(async () => new Blob(["sample-voice"], { type: "audio/mpeg" })),
}));
import { renderApp } from "../../test/renderApp.js";
import {
  addMockReply,
  createMockGift,
  getMockGift,
  getMockGiftByToken,
  getRepliesForGift,
  recordMockGiftOpen,
  resetMockStoreForTests,
  upgradeMockGift,
  deleteMockGift,
  deleteMockReply,
} from "./store.js";
import { DEMO_GIFT_ID } from "./demo.js";
import { clearMockAudioMemory, deleteMockAudio, getMockAudio, putMockAudio } from "./audioStore.js";

afterEach(() => {
  resetMockStoreForTests();
  clearMockAudioMemory();
});

function makeGift(
  plan: "FREE" | "FULL_MOMENT" = "FREE",
  overrides: { requirePin?: boolean } = {},
) {
  return createMockGift({
    occasion: "birthday",
    plan,
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "For Amina — may your day feel bright.",
    senderEmail: "sam@example.com",
    melodySlug: "placeholder-birthday-1",
    musicVolume: 0.35,
    voiceVolume: 1,
    voiceDurationMs: 11_000,
    hasStoredVoice: false,
    ...overrides,
  });
}

describe("mock store", () => {
  it("creates unguessable ids, a 4-digit PIN and separate management tokens", () => {
    const one = makeGift();
    const two = makeGift();

    expect(one.id).not.toBe(two.id);
    expect(one.managementToken).not.toBe(two.managementToken);
    expect(one.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(one.pin).toMatch(/^\d{4}$/);
    expect(one.melodyExternal).toBeNull();
    expect(one.managementToken.length).toBeGreaterThanOrEqual(40);
    expect(getMockGift(one.id)?.recipientName).toBe("Amina");
    expect(getMockGiftByToken(one.managementToken)?.id).toBe(one.id);
    expect(getMockGiftByToken("not-a-token")).toBeNull();
  });

  it("sets storage lifetime from the plan and extends it on upgrade", () => {
    const now = new Date("2026-12-24T10:00:00.000Z");
    const free = createMockGift(
      {
        occasion: "love",
        plan: "FREE",
        recipientName: "Amina",
        senderName: "Sam",
        dedication: "A line.",
        senderEmail: "sam@example.com",
        melodySlug: "placeholder-love-1",
        musicVolume: 0.35,
        voiceVolume: 1,
        voiceDurationMs: null,
        hasStoredVoice: false,
      },
      now,
    );
    expect(free.expiresAt).toBe("2027-01-23T10:00:00.000Z");

    const upgradedAt = new Date("2027-01-01T10:00:00.000Z");
    const upgraded = upgradeMockGift(free.id, upgradedAt);
    expect(upgraded?.plan).toBe("FULL_MOMENT");
    expect(upgraded?.upgradedAt).toBe("2027-01-01T10:00:00.000Z");
    expect(upgraded?.expiresAt).toBe("2028-01-01T10:00:00.000Z");

    const full = createMockGift(
      {
        occasion: "love",
        plan: "FULL_MOMENT",
        recipientName: "Amina",
        senderName: "Sam",
        dedication: "A line.",
        senderEmail: "sam@example.com",
        melodySlug: "placeholder-love-1",
        musicVolume: 0.35,
        voiceVolume: 1,
        voiceDurationMs: null,
        hasStoredVoice: false,
      },
      now,
    );
    expect(full.expiresAt).toBe("2027-12-24T10:00:00.000Z");
  });

  it("counts opens only when recordMockGiftOpen is called", () => {
    const gift = makeGift();
    expect(gift.openCount).toBe(0);
    expect(gift.firstOpenedAt).toBeNull();

    const first = recordMockGiftOpen(gift.id, new Date("2026-12-24T11:00:00.000Z"));
    const second = recordMockGiftOpen(gift.id, new Date("2026-12-24T12:00:00.000Z"));

    expect(first?.openCount).toBe(1);
    expect(first?.firstOpenedAt).toBe("2026-12-24T11:00:00.000Z");
    expect(second?.openCount).toBe(2);
    expect(second?.firstOpenedAt).toBe("2026-12-24T11:00:00.000Z");
    expect(second?.lastOpenedAt).toBe("2026-12-24T12:00:00.000Z");
  });

  it("stores replies, checks the delete token, and removes replies on gift delete", () => {
    const gift = makeGift();
    const note = addMockReply({ giftId: gift.id, kind: "TEXT", text: "A private note." });
    const reaction = addMockReply({ giftId: gift.id, kind: "REACTION", emoji: "❤️" });

    expect(getRepliesForGift(gift.id)).toHaveLength(2);
    expect(deleteMockReply(note.id, "wrong-token")).toBeNull();
    expect(getRepliesForGift(gift.id)).toHaveLength(2);

    expect(deleteMockReply(note.id, note.deleteToken)?.id).toBe(note.id);
    expect(getRepliesForGift(gift.id).map((reply) => reply.id)).toEqual([reaction.id]);

    deleteMockGift(gift.id);
    expect(getMockGift(gift.id)).toBeNull();
    expect(getRepliesForGift(gift.id)).toHaveLength(0);
  });

  it("includes built-in sample replies for the demo gift", () => {
    const replies = getRepliesForGift(DEMO_GIFT_ID);
    expect(replies.length).toBeGreaterThanOrEqual(3);
    expect(replies.map((reply) => reply.kind)).toEqual(
      expect.arrayContaining(["TEXT", "REACTION", "VOICE"]),
    );
    addMockReply({ giftId: DEMO_GIFT_ID, kind: "TEXT", text: "Extra demo reply" });
    expect(getRepliesForGift(DEMO_GIFT_ID).length).toBeGreaterThanOrEqual(4);
  });

  it("keeps mock audio in memory when IndexedDB is unavailable", async () => {
    const blob = new Blob(["hello"], { type: "audio/webm" });
    await putMockAudio("gift:abc", blob);
    expect(await getMockAudio("gift:abc")).toBe(blob);
    await deleteMockAudio(["gift:abc"]);
    expect(await getMockAudio("gift:abc")).toBeNull();
  });
});

describe("Management page replies (free for now)", () => {
  it("shows replies on a Free gift without any paywall or upgrade prompt", async () => {
    const gift = makeGift("FREE");
    const secret = "Reply visible on Free now.";
    addMockReply({ giftId: gift.id, kind: "TEXT", text: secret });
    addMockReply({ giftId: gift.id, kind: "REACTION", emoji: "❤️" });

    const { container } = renderApp([`/manage/${gift.managementToken}`]);

    expect(await screen.findByRole("heading", { level: 1, name: "For Amina" })).toBeInTheDocument();
    expect(screen.getByText("Free plan")).toBeInTheDocument();
    expect(screen.getByText(secret)).toBeInTheDocument();
    expect(screen.getByText("Reacted with love")).toBeInTheDocument();
    expect(container.innerHTML).toContain("❤️");
    expect(screen.queryByText(/Upgrade/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Upgrade/i })).not.toBeInTheDocument();
    expect(getMockGift(gift.id)?.plan).toBe("FREE");
  });

  it("creates a no-PIN gift and shows No PIN on its management page", async () => {
    const gift = makeGift("FREE", { requirePin: false });
    expect(gift.pin).toBe("");
    expect(gift.pinRequired).toBe(false);
    recordMockGiftOpen(gift.id);

    renderApp([`/manage/${gift.managementToken}`]);
    expect(await screen.findByRole("heading", { level: 1, name: "For Amina" })).toBeInTheDocument();
    expect(screen.getByText("No PIN")).toBeInTheDocument();
    expect(screen.queryByText(/^PIN /)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Opened" })).toBeInTheDocument();
  });

  it("shows built-in demo replies on the Free demo management link", async () => {
    renderApp(["/manage/demo"]);
    expect(await screen.findByText(/I can’t stop smiling/)).toBeInTheDocument();
    expect(screen.getByText("Reacted with love")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Play voice reply" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument();
  });

  it("shows demo replies on the unlocked demo preview link", async () => {
    renderApp(["/manage/demo?plan=full"]);
    expect(await screen.findByText("Full moment")).toBeInTheDocument();
    expect(screen.getByText(/I can’t stop smiling/)).toBeInTheDocument();
    expect(screen.getByText("Reacted with love")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Play voice reply" }),
    ).toBeInTheDocument();
  });

  it("deletes a gift after confirmation and shows a generic unavailable page for its link", async () => {
    const user = userEvent.setup();
    const gift = makeGift("FREE");
    const { unmount } = renderApp([`/manage/${gift.managementToken}`]);

    await user.click(await screen.findByRole("button", { name: "Delete this moment" }));
    const confirm = await screen.findByRole("button", { name: "Yes, delete forever" });
    await user.click(confirm);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "This moment has been deleted." }),
      ).toBeInTheDocument();
    });
    expect(getMockGift(gift.id)).toBeNull();
    unmount();

    renderApp([`/gift/${gift.id}`]);
    const unavailable = await screen.findByRole("heading", {
      level: 1,
      name: "This little moment isn’t available.",
    });
    expect(unavailable).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("Amina");
  });

  it("shows a generic unavailable state for an invalid management token", async () => {
    renderApp(["/manage/not-a-real-token"]);
    expect(
      await screen.findByRole("heading", { level: 1, name: "This management link isn’t available." }),
    ).toBeInTheDocument();
    const region = screen.getByRole("main");
    expect(within(region).getByRole("link", { name: "Make a little moment" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
