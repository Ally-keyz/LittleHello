import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const shortFixture = path.join(here, "fixtures", "sample-short.wav");

test("the supplied confetti Lottie plays for about two seconds after the voice ends", async ({
  page,
}) => {
  test.setTimeout(45_000);

  await page.goto("/create/record");
  await page.locator('input[type="file"]').setInputFiles(shortFixture);
  await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Preview gift" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "A look before you send" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Open your gift" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "From Sam" })).toBeVisible({
    timeout: 5000,
  });

  // 1.2 s melody prelude + 1.6 s voice: once it finishes the button becomes Replay
  // and the recoloured confetti Lottie appears inside the preview frame.
  await expect(page.getByRole("button", { name: "Replay message" })).toBeVisible({
    timeout: 9000,
  });
  const confetti = page.locator('[data-lottie="confetti"]');
  await expect(confetti).toBeVisible({ timeout: 3000 });
  await expect(confetti.locator("svg")).toBeVisible();

  // It is a short ending, not a permanent overlay.
  await expect(confetti).toHaveCount(0, { timeout: 4500 });
  await expect(page.getByRole("button", { name: "Replay message" })).toBeVisible();
});

test("the confetti ending is skipped when reduced motion is requested", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    permissions: ["microphone"],
  });
  const page = await context.newPage();
  try {
    await page.goto("http://127.0.0.1:5173/create/record");
    await page.locator('input[type="file"]').setInputFiles(shortFixture);
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: "Preview gift" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "A look before you send" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Open your gift" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "From Sam" })).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByRole("button", { name: "Replay message" })).toBeVisible({
      timeout: 9000,
    });
    await expect(page.locator('[data-lottie="confetti"]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
