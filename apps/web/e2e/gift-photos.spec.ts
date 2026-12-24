import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { expectMobileFit } from "./helpers.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => path.join(here, "fixtures", name);
const photos = [fixture("photo-1.png"), fixture("photo-2.png"), fixture("photo-3.png")];
const longVoice = fixture("long-voice.wav");

test("optional photos form a fading memory circle around the voice, revealed one by one 3 seconds before the end", async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);

  // ── Sender: attach three photos (remove one, add it back), record, preview ──
  await page.goto("/create/dedication");
  await page.getByLabel("Their name").fill("Amina");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("One line for them").fill("For Amina — may your day feel bright.");
  await page.locator("#gift-image-input").setInputFiles(photos);
  await expect(page.locator('[data-draft-photo="true"]')).toHaveCount(3);
  await expect(page.getByAltText("Selected photo 1 preview")).toBeVisible();
  await expect(page.getByText("3 / 6")).toBeVisible();

  await page.getByRole("button", { name: /Remove photo 3/ }).click();
  await expect(page.locator('[data-draft-photo="true"]')).toHaveCount(2);
  await page.locator("#gift-image-input").setInputFiles(photos[2]!);
  await expect(page.locator('[data-draft-photo="true"]')).toHaveCount(3);

  // The Dedication step fits the viewport with photos attached (verified for
  // all 6 photos in the mobile-360 suite); it must not need vertical scrolling.
  const fitsBeforeContinue = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  expect(fitsBeforeContinue.scrollHeight).toBeLessThanOrEqual(fitsBeforeContinue.innerHeight);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Say it in your voice" }),
  ).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(longVoice);
  await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Preview gift" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "A look before you send" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open your gift" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "From Sam" })).toBeVisible({
    timeout: 8000,
  });

  // In the preview the photos sit around the voice player and are hidden
  // until 3 seconds before the 8-second recording finishes.
  const previewPhotos = page.locator('[data-memory-photo="true"]');
  await expect(previewPhotos).toHaveCount(3);
  await expect(previewPhotos.first()).toHaveAttribute("data-memory-visible", "false");
  await expect(page.locator('[data-memory-backdrop="true"]')).toBeVisible();

  await expect(previewPhotos.first()).toHaveAttribute("data-memory-visible", "true", {
    timeout: 12_000,
  });
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll('[data-memory-photo="true"]')).every(
            (element) => Number(getComputedStyle(element).opacity) > 0.55,
          ),
        ),
      { timeout: 8000 },
    )
    .toBe(true);

  // ── Publish (API stores the photos via the configured image provider) ────
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Choose how to send it" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ready when you are." }),
  ).toBeVisible();
  await page.getByLabel("Your email").fill("sam@example.com");
  await page.getByRole("button", { name: "Publish my gift" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your gift is ready to share." }),
  ).toBeVisible({ timeout: 15_000 });
  const giftLink = await page.locator("#gift-link").inputValue();
  const giftPin = (await page.locator("[data-gift-pin]").getAttribute("data-gift-pin")) ?? "";

  // ── Recipient in a fresh context: memory circle plays with the premix ────
  const recipientContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["microphone"],
  });
  const recipientPage = await recipientContext.newPage();
  await recipientPage.goto(giftLink);
  await recipientPage.getByLabel("PIN to open").fill(giftPin);
  await recipientPage.getByRole("button", { name: "Open your gift" }).click();
  await expect(
    recipientPage.getByRole("heading", { level: 1, name: "From Sam" }),
  ).toBeVisible({ timeout: 8000 });

  const photosLocator = recipientPage.locator('[data-memory-photo="true"]');
  await expect(photosLocator).toHaveCount(3);
  // 8 s voice + 1.2 s melody prelude + tail → still hidden when listen view opens.
  await expect(photosLocator.first()).toHaveAttribute("data-memory-visible", "false");

  // Record the order in which photos start becoming visible.
  await recipientPage.evaluate(() => {
    const state = window as unknown as { __memoryOrder?: number[] };
    state.__memoryOrder = [];
    const tick = (): void => {
      document.querySelectorAll('[data-memory-photo="true"]').forEach((element, index) => {
        if (
          Number(getComputedStyle(element).opacity) > 0.04 &&
          state.__memoryOrder &&
          !state.__memoryOrder.includes(index)
        ) {
          state.__memoryOrder.push(index);
        }
      });
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });

  await expect(photosLocator.first()).toHaveAttribute("data-memory-visible", "true", {
    timeout: 12_000,
  });

  // Layout: huge borderless photos form a full-screen background circle
  // around the voice message — no card-contained stage and no popup overlay.
  const layout = await recipientPage.evaluate(() => {
    const backdropEl = document.querySelector('[data-memory-backdrop="true"]');
    if (!backdropEl) {
      return null;
    }
    const backdropRect = backdropEl.getBoundingClientRect();
    const box = (rect: DOMRect) => ({
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      width: rect.width,
      height: rect.height,
    });
    const photoBoxes = Array.from(document.querySelectorAll('[data-memory-photo="true"]')).map(
      (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          ...box(rect),
          position: getComputedStyle(element.parentElement ?? element).position,
          borderWidth: style.borderTopWidth,
          opacity: Number(style.opacity),
        };
      },
    );
    return {
      backdrop: box(backdropRect),
      photos: photoBoxes,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
    };
  });
  expect(layout).not.toBeNull();
  if (!layout) {
    return;
  }
  const backdrop = layout.backdrop;
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport.width);
  expect(backdrop.width).toBeGreaterThanOrEqual(layout.viewport.width - 1);
  expect(backdrop.height).toBeGreaterThanOrEqual(layout.viewport.height - 1);
  expect(layout.photos).toHaveLength(3);
  for (const photo of layout.photos) {
    expect(photo.position).not.toBe("fixed");
    // Super-big, borderless memory photos in the background (64vw ≈ 250 px here).
    expect(photo.width).toBeGreaterThanOrEqual(200);
    expect(photo.height).toBeGreaterThanOrEqual(200);
    expect(photo.borderWidth).toBe("0px");
  }
  // Circle around the whole screen centre: upper-right, bottom, upper-left.
  expect(layout.photos[0]!.cx).toBeGreaterThan(backdrop.cx);
  expect(layout.photos[0]!.cy).toBeLessThan(backdrop.cy);
  expect(layout.photos[1]!.cy).toBeGreaterThan(backdrop.cy);
  expect(Math.abs(layout.photos[1]!.cx - backdrop.cx)).toBeLessThan(30);
  expect(layout.photos[2]!.cx).toBeLessThan(backdrop.cx);
  expect(layout.photos[2]!.cy).toBeLessThan(backdrop.cy);

  // They fade in one after another in attachment order.
  await expect
    .poll(
      async () =>
        recipientPage.evaluate(
          () => (window as unknown as { __memoryOrder?: number[] }).__memoryOrder ?? [],
        ),
      { timeout: 8000 },
    )
    .toEqual([0, 1, 2]);
  await expect
    .poll(
      async () =>
        recipientPage.evaluate(() =>
          Array.from(document.querySelectorAll('[data-memory-photo="true"]')).every(
            (element) => Number(getComputedStyle(element).opacity) > 0.55,
          ),
        ),
      { timeout: 8000 },
    )
    .toBe(true);

  await expectMobileFit(recipientPage);
  await recipientContext.close();
});

test("Dedication fits 360×800 without scrolling with the maximum 6 photos attached", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/create/dedication");
  await expect(
    page.getByRole("heading", { level: 1, name: "A few words, then your voice." }),
  ).toBeVisible();
  await page.locator("#gift-image-input").setInputFiles([...photos, ...photos]);
  await expect(page.locator('[data-draft-photo="true"]')).toHaveCount(6);
  await expect(page.getByText("6 / 6")).toBeVisible();
  const metrics = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
    rowRight: document.querySelector('[data-draft-photo="true"]')?.parentElement?.getBoundingClientRect().right ?? 0,
  }));
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  expect(metrics.rowRight).toBeLessThanOrEqual(metrics.innerWidth);
  await expectMobileFit(page);
});
