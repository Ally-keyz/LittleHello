import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { expectMobileFit } from "./helpers.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");
const REPLY_TEXT = "No PIN needed to reply — thank you!";
const APP_ORIGIN = "http://127.0.0.1:5173";

test("a gift published without a PIN opens from its link alone, takes replies and shows No PIN in management", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  // ── Sender: dedicate, record, preview, turn the PIN off on Plan, publish ──
  await page.goto("/create/dedication");
  await expect(
    page.getByRole("heading", { level: 1, name: "A few words, then your voice." }),
  ).toBeVisible();
  await page.getByLabel("Their name").fill("Amina");
  await page.getByLabel("Your name").fill("Sam");
  await page
    .getByLabel("One line for them")
    .fill("For Amina — may your day feel as bright as you make ours.");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Say it in your voice" }),
  ).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Preview gift" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "A look before you send" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open your gift" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "From Sam" })).toBeVisible({
    timeout: 6000,
  });
  await page.getByRole("button", { name: "Continue" }).click();

  // Plan: the PIN is required by default; switch it off for this gift.
  await expect(
    page.getByRole("heading", { level: 1, name: "Choose how to send it" }),
  ).toBeVisible();
  const pinToggle = page.getByRole("switch", { name: "Require a 4-digit PIN to open" });
  await expect(pinToggle).toBeChecked();
  await pinToggle.click();
  await expect(pinToggle).not.toBeChecked();
  await expect(
    page.getByText("Off — no PIN needed; anyone with the gift link can open it."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Share: publish with the PIN requirement off.
  await expect(
    page.getByRole("heading", { level: 1, name: "Ready when you are." }),
  ).toBeVisible();
  await page.getByLabel("Your email").fill("sam@example.com");
  await page.getByRole("button", { name: "Publish my gift" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your gift is ready to share." }),
  ).toBeVisible({ timeout: 15_000 });

  const giftLink = await page.locator("#gift-link").inputValue();
  expect(giftLink).toMatch(/\/gift\/[0-9a-f-]{36}$/);
  const manageHref = await page
    .getByRole("link", { name: "Open management" })
    .getAttribute("href");
  expect(manageHref).toMatch(/^\/manage\/[A-Za-z0-9_-]{20,}$/);

  // No PIN card, copy text or WhatsApp text mentions a PIN.
  await expect(page.locator("[data-gift-pin]")).toHaveCount(0);
  await expect(page.locator('[data-no-pin="true"]')).toBeVisible();
  await expect(page.locator('[data-no-pin="true"]')).toContainText("No PIN needed");
  await expect(page.getByText("Send them the link. It opens as soon as they tap")).toBeVisible();

  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copied link", exact: true })).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => navigator.clipboard.readText()))
    .toContain(giftLink);
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).not.toContain("PIN");
  expect(clipboard).not.toContain("Amina");

  const whatsappHref = await page
    .getByRole("link", { name: "Share on WhatsApp" })
    .getAttribute("href");
  const whatsappText = decodeURIComponent(whatsappHref ?? "");
  expect(whatsappText).toContain(giftLink);
  expect(whatsappText).not.toContain("PIN");

  // ── Recipient: fresh context, no PIN input, open from the link alone ─────
  const recipientContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["microphone"],
  });
  const recipientPage = await recipientContext.newPage();
  await recipientPage.goto(giftLink);
  await expect(
    recipientPage.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
  ).toBeVisible({ timeout: 8000 });
  await expect(recipientPage.locator("#gift-pin")).toHaveCount(0);
  await expect(recipientPage.getByLabel("PIN to open")).toHaveCount(0);
  await expect(recipientPage.getByText("No PIN needed for this gift.")).toBeVisible();

  await recipientPage.getByRole("button", { name: "Open your gift" }).click();
  await expect(recipientPage.getByRole("heading", { level: 1, name: "From Sam" })).toBeVisible({
    timeout: 8000,
  });
  await expect(recipientPage.getByRole("button", { name: "Pause message" })).toBeVisible({
    timeout: 4000,
  });

  // Replies work without a PIN.
  await recipientPage.getByRole("button", { name: "Write a note instead" }).click();
  await expect(
    recipientPage.getByRole("heading", { level: 2, name: "Reply to Sam" }),
  ).toBeVisible();
  await recipientPage.getByLabel("Your note").fill(REPLY_TEXT);
  await recipientPage.getByRole("button", { name: "Send note" }).click();
  await expect(recipientPage.getByText("Your reply is on its way.")).toBeVisible({
    timeout: 5000,
  });
  await expectMobileFit(recipientPage);
  await recipientContext.close();

  // ── Management: no PIN badge, open counted, reply visible ────────────────
  const manageContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const managePage = await manageContext.newPage();
  await managePage.goto(new URL(manageHref ?? "", APP_ORIGIN).toString());
  await expect(
    managePage.getByRole("heading", { level: 1, name: "For Amina" }),
  ).toBeVisible();
  await expect(managePage.getByText("No PIN", { exact: true })).toBeVisible();
  await expect(managePage.getByText(/^PIN \d{4}$/)).toHaveCount(0);
  await expect(managePage.getByRole("heading", { level: 2, name: "Opened" })).toBeVisible();
  await expect(managePage.getByText(REPLY_TEXT)).toBeVisible({ timeout: 5000 });
  await manageContext.close();
});
