import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");
const REPLY_TEXT = "Sent from a different browser — it really arrived.";
const APP_ORIGIN = "http://127.0.0.1:5173";

/**
 * Proves gifts are shared through the API + MongoDB rather than browser
 * storage: publish in one browser context, then open the link, reply and
 * manage it from completely fresh contexts with no shared localStorage.
 */
test("a published gift, its audio, PIN, replies and management work across fresh browser contexts", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  // ── Sender context: create and publish a gift ─────────────────────────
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
  ).toBeVisible({ timeout: 10000 });
  const giftLink = await page.locator("#gift-link").inputValue();
  expect(giftLink).toMatch(/\/gift\/[0-9a-f-]{36}$/);
  const giftPin = (await page.locator("[data-gift-pin]").getAttribute("data-gift-pin")) ?? "";
  expect(giftPin).toMatch(/^\d{4}$/);
  const manageHref = await page
    .getByRole("link", { name: "Open management" })
    .getAttribute("href");
  expect(manageHref).toMatch(/^\/manage\/[A-Za-z0-9_-]{20,}$/);
  const manageLink = new URL(manageHref ?? "", APP_ORIGIN).toString();

  // ── Recipient context: a brand-new browser with empty storage ─────────
  const recipientContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["microphone"],
  });
  const recipientPage = await recipientContext.newPage();

  await recipientPage.goto(giftLink);
  await expect(
    recipientPage.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
  ).toBeVisible();
  await recipientPage.getByLabel("PIN to open").fill("0000");
  await recipientPage.getByRole("button", { name: "Open your gift" }).click();
  await expect(recipientPage.getByRole("alert")).toContainText("PIN doesn’t match");

  await recipientPage.getByLabel("PIN to open").fill(giftPin);
  await recipientPage.getByRole("button", { name: "Open your gift" }).click();
  await expect(recipientPage.locator('[data-lottie="gift-box"]')).toBeVisible({ timeout: 5000 });
  await expect(
    recipientPage.getByRole("heading", { level: 1, name: "From Sam" }),
  ).toBeVisible({ timeout: 8000 });
  await expect(recipientPage.getByRole("button", { name: "Pause message" })).toBeVisible({
    timeout: 4000,
  });
  // The recorded voice audio was uploaded to and streamed back from the API.
  await expect
    .poll(async () => recipientPage.locator("article").innerText(), { timeout: 8000 })
    .toMatch(/0:0[1-5] \/ 0:06/);

  await recipientPage.getByRole("button", { name: "Write a note instead" }).click();
  await expect(
    recipientPage.getByRole("heading", { level: 2, name: "Reply to Sam" }),
  ).toBeVisible();
  await recipientPage.getByLabel("Your note").fill(REPLY_TEXT);
  await recipientPage.getByRole("button", { name: "Send note" }).click();
  await expect(recipientPage.getByText("Your reply is on its way.")).toBeVisible({
    timeout: 5000,
  });
  await recipientContext.close();

  // ── Management context: another fresh browser sees open + reply ───────
  const manageContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const managePage = await manageContext.newPage();
  await managePage.goto(manageLink);
  await expect(managePage.getByRole("heading", { level: 1, name: "For Amina" })).toBeVisible({
    timeout: 8000,
  });
  await expect(managePage.getByRole("heading", { level: 2, name: "Opened" })).toBeVisible();
  await expect(managePage.getByText(REPLY_TEXT)).toBeVisible({ timeout: 4000 });

  // ── Deleting from management removes the gift server-side ─────────────
  await managePage.getByRole("button", { name: "Delete this moment" }).click();
  await managePage.getByRole("button", { name: "Yes, delete forever" }).click();
  await expect(
    managePage.getByRole("heading", { level: 1, name: "This moment has been deleted." }),
  ).toBeVisible();
  await manageContext.close();

  const checkContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const checkPage = await checkContext.newPage();
  await checkPage.goto(giftLink);
  await expect(
    checkPage.getByRole("heading", { level: 1, name: "This little moment isn’t available." }),
  ).toBeVisible({ timeout: 8000 });
  await checkContext.close();
});
