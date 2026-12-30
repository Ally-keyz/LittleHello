import { beforeEach, describe, expect, it } from "vitest";
import {
  getActiveCreatorPass,
  getOrCreateCreatorPass,
  importCreatorPassFile,
  saveGiftToCreatorPass,
  signInWithCredentials,
  signOutCreatorPass,
} from "./creatorPass.js";

describe("creatorPass browser persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = "lh_creator_pass=; Max-Age=0; Path=/";
  });

  it("generates a username and secret key and persists them in localStorage and cookies", () => {
    const pass = getOrCreateCreatorPass("Amina");
    expect(pass.username).toMatch(/^amina-[a-z]+-\d{4}$/);
    expect(pass.secretKey).toMatch(/^LH-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(document.cookie).toContain("lh_creator_pass=");
    expect(getActiveCreatorPass()?.username).toBe(pass.username);
  });

  it("saves gifts and supports sign-out and sign-in with credentials", () => {
    const pass = saveGiftToCreatorPass(
      {
        kind: "GROUP",
        id: "grp-1",
        recipientName: "Sam",
        occasion: "birthday",
        manageUrl: "/group/manage/abc",
        shareUrl: "/group/invite/xyz",
        createdAt: new Date().toISOString(),
      },
      "Maya",
    );
    expect(pass.gifts).toHaveLength(1);

    signOutCreatorPass();
    expect(getActiveCreatorPass()).toBeNull();

    const wrong = signInWithCredentials(pass.username, "LH-0000-0000-0000");
    expect(wrong).toBeNull();

    const restored = signInWithCredentials(pass.username, pass.secretKey);
    expect(restored?.gifts).toHaveLength(1);
    expect(restored?.gifts[0]?.recipientName).toBe("Sam");
  });

  it("imports a valid downloaded key file and rejects invalid JSON", () => {
    const bad = importCreatorPassFile("{not-json");
    expect(bad.ok).toBe(false);

    const good = importCreatorPassFile(
      JSON.stringify({
        version: 1,
        username: "sunny-echo-1234",
        secretKey: "LH-ABCD-EFGH-2345",
        createdAt: "2026-12-30T10:00:00Z",
        gifts: [
          {
            kind: "SINGLE",
            id: "gift-1",
            recipientName: "Lina",
            occasion: "love",
            manageUrl: "/manage/tok",
            shareUrl: "/gift/gift-1",
            pin: "4821",
            createdAt: "2026-12-30T10:00:00Z",
          },
        ],
      }),
    );
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.pass.username).toBe("sunny-echo-1234");
      expect(good.pass.gifts).toHaveLength(1);
    }
  });
});
