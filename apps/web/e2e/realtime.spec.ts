import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");
const API_ORIGIN = "http://127.0.0.1:3001";
const WEB_ORIGIN = "http://127.0.0.1:5173";

test("management shows opens, replies and deletions live without refreshing", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120_000);

  // Publish a real gift through the API so the test focuses on live updates.
  const published = await request.post(`${API_ORIGIN}/api/v1/gifts`, {
    multipart: {
      metadata: JSON.stringify({
        occasion: "birthday",
        plan: "FREE",
        recipientName: "Amina",
        senderName: "Sam",
        dedication: "For Amina — a little moment.",
        senderEmail: "sam@example.com",
        melodySlug: "placeholder-birthday-1",
        melodyExternal: null,
        musicVolume: 0.35,
        voiceVolume: 1,
        voiceDurationMs: 5000,
      }),
      audio: {
        name: "voice.wav",
        mimeType: "audio/wav",
        buffer: readFileSync(fixture),
      },
    },
  });
  expect(published.status()).toBe(201);
  const gift = (await published.json()) as {
    id: string;
    pin: string;
    managementToken: string;
  };

  // ── Sender keeps the management page open (no reloads after this point) ──
  await page.goto(`/manage/${gift.managementToken}`);
  await expect(page.getByRole("heading", { level: 1, name: "For Amina" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Not opened yet" })).toBeVisible();
  await expect(page.getByText("Live updates on")).toBeVisible({ timeout: 6000 });

  // ── Recipient opens the link in a separate fresh browser context ──────
  const recipientContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["microphone"],
  });
  const recipientPage = await recipientContext.newPage();
  await recipientPage.goto(`${WEB_ORIGIN}/gift/${gift.id}`);
  await expect(
    recipientPage.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
  ).toBeVisible();

  await recipientPage.getByLabel("PIN to open").fill(gift.pin);
  await recipientPage.getByRole("button", { name: "Open your gift" }).click();
  await expect(
    recipientPage.getByRole("heading", { level: 1, name: "From Sam" }),
  ).toBeVisible({ timeout: 8000 });

  // "Opened" appears in the sender's already-open page without a refresh.
  await expect(page.getByRole("heading", { level: 2, name: "Opened" })).toBeVisible({
    timeout: 6000,
  });

  // ── Note reply arrives live ────────────────────────────────────────────
  const noteText = "Live reply from another browser";
  await recipientPage.getByRole("button", { name: "Write a note instead" }).click();
  await recipientPage.getByLabel("Your note").fill(noteText);
  await recipientPage.getByRole("button", { name: "Send note" }).click();
  await expect(recipientPage.getByText("Your reply is on its way.")).toBeVisible({
    timeout: 6000,
  });
  await expect(page.getByText(noteText)).toBeVisible({ timeout: 6000 });

  // ── Reaction arrives live, then disappears live when the recipient deletes it ──
  await recipientPage.getByRole("button", { name: "Done" }).click();
  await recipientPage.getByRole("button", { name: "React with emoji" }).click();
  await recipientPage.getByRole("button", { name: "Fire" }).click();
  await recipientPage.getByRole("button", { name: "Send reaction" }).click();
  await expect(recipientPage.getByText("Your reply is on its way.")).toBeVisible({
    timeout: 6000,
  });
  await expect(page.getByText("Reacted with fire")).toBeVisible({ timeout: 6000 });

  await recipientPage.getByRole("button", { name: "Delete my reply" }).click();
  await expect(recipientPage.getByText("Your reply was deleted.")).toBeVisible();
  await expect(page.getByText("Reacted with fire")).toHaveCount(0, { timeout: 6000 });

  // The original note is still there and the management page was never reloaded.
  await expect(page.getByText(noteText)).toBeVisible();

  await recipientContext.close();
});
