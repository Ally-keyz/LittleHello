import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");

test.describe("Gift PIN and the box reveal (390 × 844)", () => {
  test("rejects a wrong PIN, then opens on the right PIN with the gift-box Lottie", async ({
    page,
  }) => {
    await page.goto("/gift/demo");
    await expect(
      page.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
    ).toBeVisible();

    await page.getByLabel("PIN to open").fill("9999");
    await page.getByRole("button", { name: "Open your gift" }).click();
    await expect(page.getByRole("alert")).toContainText("PIN doesn’t match");
    await expect(page.getByRole("button", { name: "Pause message" })).toHaveCount(0);

    await page.getByLabel("PIN to open").fill("1234");
    await page.getByRole("button", { name: "Open your gift" }).click();
    await expect(page.locator('[data-lottie="gift-box"]')).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole("heading", { level: 1, name: "From Sam" })).toBeVisible({
      timeout: 8000,
    });
    await expect(page.getByRole("button", { name: "Reply with your voice" })).toBeVisible();
    await expect(page.getByRole("button", { name: "React with emoji" })).toBeVisible();
  });
});

test.describe("Melody search and previews (390 × 844)", () => {
  test("search finds any song, every row has a play button, and listening does not select", async ({
    page,
  }) => {
    await page.route("https://itunes.apple.com/search**", async (route) => {
      const url = new URL(route.request().url());
      const term = url.searchParams.get("term")?.toLowerCase() ?? "";
      if (!term.includes("test song")) {
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ resultCount: 0, results: [] }),
        });
        return;
      }
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          resultCount: 1,
          results: [
            {
              trackId: 987654,
              trackName: "Test Song",
              artistName: "Test Artist",
              previewUrl: "https://preview.test/test-song.wav",
              trackTimeMillis: 180000,
            },
          ],
        }),
      });
    });
    await page.route("https://preview.test/test-song.wav", async (route) => {
      await route.fulfill({ path: fixture, contentType: "audio/wav" });
    });

    await page.goto("/create/record");
    await expect(
      page.getByRole("heading", { level: 1, name: "Say it in your voice" }),
    ).toBeVisible();

    // Each suggested melody has its own play button.
    await expect(page.getByRole("button", { name: "Play Sunlit Morning" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play Paper Lanterns" })).toBeVisible();

    // Playing a preview must not change the selected melody.
    await page.getByRole("button", { name: "Play Sunlit Morning" }).click();
    await expect(page.getByRole("button", { name: "Pause Sunlit Morning" })).toBeVisible();
    // Selecting a melody stops any preview that is currently playing.
    await page.locator("label").filter({ hasText: "Paper Lanterns" }).click();
    await expect(page.getByRole("button", { name: "Play Sunlit Morning" })).toBeVisible();
    await expect(
      page.locator('input[type="radio"][value="placeholder-birthday-2"]'),
    ).toBeChecked();

    // Placeholder search spans all occasions (not only the current mood).
    await page.getByLabel("Search songs").fill("Sunday");
    await expect(page.locator("label").filter({ hasText: "Sunday Walk" })).toBeVisible();

    // Any-song search returns a 30-second preview with a play button.
    await page.getByLabel("Search songs").fill("Test Song");
    await expect(page.locator("label").filter({ hasText: "Test Song" })).toBeVisible({
      timeout: 6000,
    });
    await expect(page.getByText("Test Artist · 30s preview")).toBeVisible();

    await page.getByRole("button", { name: "Play Test Song" }).click();
    await expect(page.getByRole("button", { name: "Pause Test Song" })).toBeVisible();
    await expect(
      page.locator('input[type="radio"][value="itunes-987654"]'),
    ).not.toBeChecked();
    await page.getByRole("button", { name: "Pause Test Song" }).click();

    // Select the song preview; the radio becomes checked.
    await page.locator("label").filter({ hasText: "Test Song" }).click();
    await expect(page.locator('input[type="radio"][value="itunes-987654"]')).toBeChecked();

    // "No melody" removes the background melody and disables Music volume.
    await page.getByLabel("Search songs").fill("");
    await page.locator("label").filter({ hasText: "No melody" }).click();
    await expect(page.locator('input[type="radio"][value="none"]')).toBeChecked();
    await expect(page.getByLabel("Music", { exact: true })).toBeDisabled();
  });

  test("a finished recording can be listened to with music while adjusting volume", async ({
    page,
  }) => {
    await page.goto("/create/record");
    await page.locator('input[type="file"]').setInputFiles(fixture);
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });

    await expect(page.getByText("Listen to your record")).toBeVisible();
    await page.getByRole("button", { name: "Listen to your record" }).click();
    await expect(page.getByRole("button", { name: "Pause your record" })).toBeVisible();

    const musicSlider = page.getByLabel("Music", { exact: true });
    await musicSlider.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(musicSlider).toHaveValue("34");

    await page.getByRole("button", { name: "Pause your record" }).click();
    await expect(page.getByRole("button", { name: "Listen to your record" })).toBeVisible();
  });
});

test.describe("Message emoji surprise (390 × 844)", () => {
  test("pops in the middle of the whole screen, then returns to the card after the text", async ({
    page,
  }) => {
    await page.goto("/create/dedication");
    await page.getByLabel("Their name").fill("Amina");
    await page.getByLabel("Your name").fill("Sam");
    await page.getByLabel("One line for them").fill("For you");
    await page.getByRole("button", { name: "Add ❤️ to your message" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Say it in your voice" }),
    ).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(fixture);
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: "Preview gift" }).click();
    await page.getByRole("button", { name: "Open your gift" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "From Sam" })).toBeVisible({
      timeout: 6000,
    });

    const surprise = page.locator('[data-emoji-surprise="true"]');
    await expect(surprise).toBeVisible({ timeout: 3000 });
    const box = await surprise.locator("span").first().boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    if (box && viewport) {
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(40);
      expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThan(60);
    }
    // While the big emoji is on screen, it is not yet inside the card.
    await expect(page.locator('[data-dedication-emoji="true"]')).toHaveCount(0);

    await expect(surprise).toHaveCount(0, { timeout: 4000 });
    await expect(page.locator('[data-dedication-emoji="true"]')).toHaveCount(1);
    await expect(page.locator("article")).toContainText("For you❤️");
  });
});
