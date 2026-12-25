import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Route } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");
const API = "http://127.0.0.1:3001";

/**
 * Regression test for the old synthetic "placeholder voice": opening a gift
 * must stay silent until the real recording has arrived, and then play only
 * the real recording. The audio request is deliberately held for several
 * seconds so any dummy voice would be heard (and the Pause button shown)
 * before the real audio is available.
 */
test("no dummy voice plays before the real recording arrives", async ({ page }) => {
  test.setTimeout(90_000);

  const metadata = {
    occasion: "birthday",
    plan: "FREE",
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "For Amina — a real voice, no dummy audio.",
    senderEmail: "sam@example.com",
    melodySlug: "placeholder-birthday-1",
    melodyExternal: null,
    musicVolume: 0.35,
    voiceVolume: 1,
    voiceDurationMs: 5000,
    requirePin: false,
  };
  const form = new FormData();
  form.set("metadata", JSON.stringify(metadata));
  form.set(
    "audio",
    new Blob([await readFile(fixture)], { type: "audio/wav" }),
    "sample-voice.wav",
  );
  const publishResponse = await fetch(`${API}/api/v1/gifts`, {
    method: "POST",
    body: form,
  });
  expect(publishResponse.status).toBe(201);
  const gift = (await publishResponse.json()) as {
    id: string;
    managementToken: string;
    hasFinalMix: boolean;
  };

  const holdMs = 6000;
  let heldAudioRequests = 0;
  const holdAudio = async (route: Route) => {
    heldAudioRequests += 1;
    await new Promise((resolve) => setTimeout(resolve, holdMs));
    await route.continue();
  };

  try {
    await page.route("**/api/v1/gifts/*/mix*", holdAudio);
    await page.route("**/api/v1/gifts/*/audio*", holdAudio);

    await page.goto(`/gift/${gift.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("No PIN needed for this gift.")).toBeVisible();

    await page.getByRole("button", { name: "Open your gift" }).click();

    // The listen view can appear while the recording is still in flight, but
    // nothing may be playing: it must show "Play message" and no Pause button.
    await expect(page.getByRole("heading", { level: 1, name: "From Sam" })).toBeVisible({
      timeout: 12_000,
    });
    await expect(page.getByRole("button", { name: "Play message", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pause message" })).toHaveCount(0);
    expect(heldAudioRequests).toBeGreaterThan(0);
    expect(gift.hasFinalMix).toBe(true);

    // Once the real recording arrives it starts automatically — still no dummy audio.
    await expect(page.getByRole("button", { name: "Pause message" })).toBeVisible({
      timeout: 15_000,
    });
    await expect
      .poll(async () => page.locator("article").innerText(), { timeout: 8000 })
      .toMatch(/0:0[1-5] \/ 0:06/);
  } finally {
    await page.unroute("**/api/v1/gifts/*/mix*");
    await page.unroute("**/api/v1/gifts/*/audio*");
    await fetch(`${API}/api/v1/manage/${gift.managementToken}`, { method: "DELETE" });
  }
});
