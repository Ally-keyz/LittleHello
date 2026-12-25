import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { expectMobileFit } from "./helpers.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => path.join(here, "fixtures", name);
const photos = [fixture("photo-1.png"), fixture("photo-2.png"), fixture("photo-3.png")];
const longVoice = fixture("long-voice.wav");

test("optional photos hang as clear tags off the voice note, fade in one by one 2 seconds after opening, and everything fits without scrolling", async ({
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

  // The Dedication step fits the viewport with photos attached (all 6 are
  // verified in the mobile-360 test below); it must not need vertical scroll.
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

  // In the preview the photo tags hang off the voice note and stay hidden for
  // the first 2 seconds after the message opens, then fade in one by one.
  const previewPhotos = page.locator('[data-memory-photo="true"]');
  await expect(previewPhotos).toHaveCount(3);
  await expect(previewPhotos.first()).toHaveAttribute("data-memory-visible", "false");
  await expect(page.locator('[data-memory-tags="true"]')).toBeVisible();

  await expect(previewPhotos.first()).toHaveAttribute("data-memory-visible", "true", {
    timeout: 12_000,
  });
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll('[data-memory-photo="true"]')).every(
            (element) => Number(getComputedStyle(element).opacity) > 0.9,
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

  // ── Recipient mobile (390×844): fresh context, everything fits one screen ─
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
  // Hidden as soon as the listen view opens; start fading in 2 seconds later.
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
    timeout: 10_000,
  });

  const measureLayout = (pageInstance: typeof recipientPage) =>
    pageInstance.evaluate(() => {
      const box = (element: Element | null) => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
          width: rect.width,
          height: rect.height,
        };
      };
      const tagsEl = document.querySelector('[data-memory-tags="true"]');
      const photoBoxes = Array.from(document.querySelectorAll('[data-memory-photo="true"]')).map(
        (element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            cx: rect.left + rect.width / 2,
            cy: rect.top + rect.height / 2,
            width: rect.width,
            height: rect.height,
            position: getComputedStyle(element.parentElement ?? element).position,
            borderWidth: style.borderTopWidth,
            opacity: Number(style.opacity),
          };
        },
      );
      return {
        tags: box(tagsEl),
        tagsChildCount: tagsEl?.children.length ?? 0,
        card: box(document.querySelector("article")),
        reply: box(document.querySelector('aside[aria-label="Reply to the sender"]')),
        footerLink: box(document.querySelector('main a[href="/"]')),
        photos: photoBoxes,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
      };
    });

  const layout = await measureLayout(recipientPage);
  expect(layout.tags).not.toBeNull();
  expect(layout.card).not.toBeNull();
  expect(layout.reply).not.toBeNull();
  expect(layout.footerLink).not.toBeNull();
  const tags = layout.tags!;
  const card = layout.card!;
  const reply = layout.reply!;
  const footerLink = layout.footerLink!;

  // No scroll indicator: everything (including "Make one for someone") fits.
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport.width);
  expect(layout.scrollHeight).toBeLessThanOrEqual(layout.viewport.height);
  expect(footerLink.bottom).toBeLessThanOrEqual(layout.viewport.height);
  expect(reply.bottom).toBeLessThanOrEqual(footerLink.top + 2);

  // Tags hang directly off the voice note; no fog/scrim children.
  expect(layout.tagsChildCount).toBe(3);
  expect(tags.top).toBeLessThanOrEqual(card.bottom + 1);
  expect(tags.top).toBeGreaterThanOrEqual(card.bottom - 20);
  expect(tags.bottom).toBeLessThanOrEqual(reply.top + 2);
  expect(layout.photos).toHaveLength(3);
  for (const photo of layout.photos) {
    expect(photo.position).not.toBe("fixed");
    // Large, borderless tags fully visible inside the screen.
    expect(photo.width).toBeGreaterThanOrEqual(95);
    expect(photo.height).toBeGreaterThanOrEqual(95);
    expect(photo.borderWidth).toBe("0px");
    expect(photo.left).toBeGreaterThanOrEqual(-1);
    expect(photo.right).toBeLessThanOrEqual(layout.viewport.width + 1);
    expect(photo.top).toBeGreaterThanOrEqual(card.bottom - 2);
    expect(photo.bottom).toBeLessThanOrEqual(layout.viewport.height + 1);
  }
  // Fanned left → right under the voice note.
  expect(layout.photos[0]!.cx).toBeLessThan(layout.photos[1]!.cx);
  expect(layout.photos[1]!.cx).toBeLessThan(layout.photos[2]!.cx);

  // They fade in one after another in attachment order, to full visibility.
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
            (element) => Number(getComputedStyle(element).opacity) > 0.9,
          ),
        ),
      { timeout: 8000 },
    )
    .toBe(true);

  await expectMobileFit(recipientPage);

  // Smaller 360×800 mobile still fits everything with no scrolling.
  await recipientPage.setViewportSize({ width: 360, height: 800 });
  await recipientPage.waitForTimeout(150);
  const small = await measureLayout(recipientPage);
  expect(small.scrollWidth).toBeLessThanOrEqual(360);
  expect(small.scrollHeight).toBeLessThanOrEqual(800);
  expect(small.footerLink!.bottom).toBeLessThanOrEqual(800);
  for (const photo of small.photos) {
    expect(photo.left).toBeGreaterThanOrEqual(-1);
    expect(photo.right).toBeLessThanOrEqual(361);
    expect(photo.bottom).toBeLessThanOrEqual(801);
  }
  await expectMobileFit(recipientPage);
  await recipientContext.close();

  // ── Desktop 1280×800: voice left, replies right, tags hang below voice; all fit ──
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    permissions: ["microphone"],
  });
  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto(giftLink);
  await desktopPage.getByLabel("PIN to open").fill(giftPin);
  await desktopPage.getByRole("button", { name: "Open your gift" }).click();
  await expect(
    desktopPage.getByRole("heading", { level: 1, name: "From Sam" }),
  ).toBeVisible({ timeout: 8000 });
  await expect(desktopPage.locator('[data-memory-photo="true"]').first()).toHaveAttribute(
    "data-memory-visible",
    "true",
    { timeout: 10_000 },
  );
  const desktop = await measureLayout(desktopPage);
  expect(desktop.tags).not.toBeNull();
  expect(desktop.card).not.toBeNull();
  expect(desktop.reply).not.toBeNull();
  expect(desktop.footerLink).not.toBeNull();
  // Voice section left, reply buttons right.
  expect(desktop.reply!.left).toBeGreaterThanOrEqual(desktop.card!.right);
  expect(desktop.card!.cx).toBeLessThan(desktop.reply!.cx);
  // Photo tags hang off the voice note (under the left/voice section).
  expect(desktop.tags!.top).toBeLessThanOrEqual(desktop.card!.bottom + 1);
  expect(desktop.tags!.top).toBeGreaterThanOrEqual(desktop.card!.bottom - 20);
  expect(desktop.tags!.right).toBeLessThanOrEqual(desktop.reply!.left + 2);
  for (const photo of desktop.photos) {
    expect(photo.width).toBeGreaterThanOrEqual(125);
    expect(photo.height).toBeGreaterThanOrEqual(125);
    expect(photo.borderWidth).toBe("0px");
    expect(photo.left).toBeGreaterThanOrEqual(-1);
    expect(photo.right).toBeLessThanOrEqual(desktop.viewport.width + 1);
    expect(photo.bottom).toBeLessThanOrEqual(desktop.viewport.height + 1);
  }
  // Everything including "Make one for someone" fits without scrolling.
  expect(desktop.scrollWidth).toBeLessThanOrEqual(desktop.viewport.width);
  expect(desktop.scrollHeight).toBeLessThanOrEqual(desktop.viewport.height);
  expect(desktop.footerLink!.bottom).toBeLessThanOrEqual(desktop.viewport.height);
  await desktopContext.close();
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
    rowRight:
      document.querySelector('[data-draft-photo="true"]')?.parentElement?.getBoundingClientRect()
        .right ?? 0,
  }));
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  expect(metrics.rowRight).toBeLessThanOrEqual(metrics.innerWidth);
  await expectMobileFit(page);
});
