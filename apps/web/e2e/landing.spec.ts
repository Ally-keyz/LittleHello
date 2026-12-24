import { expect, test } from "@playwright/test";
import { expectMobileFit } from "./helpers.js";

test.describe("Landing (390 × 844)", () => {
  test("shows the brief's hero and plays a clearly-labelled sample", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { level: 1, name: "Make a little moment matter." }),
    ).toBeVisible();
    await expect(
      page.getByText("Record your voice, add a melody and send it as a gift."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Make a little moment" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hear a sample" })).toBeVisible();
    // The supplied "letter envelope" Lottie replaces the static SVG envelope.
    await expect(page.locator('[data-lottie="letter-envelope"]')).toBeVisible();
    await expect(page.locator('[data-lottie="letter-envelope"] svg')).toBeVisible();
    await expectMobileFit(page);

    await page.getByRole("button", { name: "Hear a sample" }).click();

    await expect(page.getByText("A little sample")).toBeVisible();
    await expect(page.getByText("Placeholder voice & melody")).toBeVisible();

    // Audio only starts from the tap; once playing the button becomes Pause.
    const pause = page.getByRole("button", { name: "Pause message" });
    await expect(pause).toBeVisible({ timeout: 10_000 });
    // Melody leads for 1.2 s, then the voice starts and the analyser waveform moves.
    await expect
      .poll(async () => page.locator("article").innerText(), { timeout: 10_000 })
      .toMatch(/0:0[1-8] \/ 0:09/);
    const waveform = page.locator("[data-active]").first();
    await expect(waveform).toHaveAttribute("data-active", "true");

    await pause.click();
    await expect(page.getByRole("button", { name: "Play message" })).toBeVisible();

    await page.getByRole("button", { name: "Hide the sample" }).click();
    await expect(page.getByText("A little sample")).toBeHidden({ timeout: 2000 });
  });

  test("primary button leads into the occasion step with the right document title", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("LittleHello — Make a little moment matter.");
    await page.getByRole("link", { name: "Make a little moment" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "What’s the moment?" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/create\/occasion$/);
  });
});
