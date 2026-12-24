import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");

test.describe("Record step", () => {
  test("records and re-records with a live waveform and timer", async ({ page }) => {
    await page.goto("/create/record");
    await expect(page.getByRole("heading", { level: 1, name: "Say it in your voice" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview gift" })).toBeDisabled();

    await page.getByRole("button", { name: "Start recording" }).click();
    await expect(page.getByRole("button", { name: "Stop recording" })).toBeVisible({
      timeout: 6000,
    });
    await expect(page.locator("[role=status]").filter({ hasText: "Recording" }).first()).toBeVisible();

    // The live analyser waveform is active and the timer moves.
    const activeWaveform = page.locator('[data-active="true"]').first();
    await expect(activeWaveform).toBeVisible();
    await expect
      .poll(async () => page.locator('[role="status"]').first().innerText(), { timeout: 4000 })
      .toContain("Recording");
    await page.waitForTimeout(1300);
    await expect(page.getByText(/0:0[1-9] \/ 1:00/)).toBeVisible();

    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 6000 });
    await expect(page.getByText("Your recorded voice note")).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview gift" })).toBeEnabled();

    // Record again replaces the take with a fresh recording.
    await page.getByRole("button", { name: "Record again" }).click();
    await expect(page.getByRole("button", { name: "Stop recording" })).toBeVisible({
      timeout: 6000,
    });
    await page.waitForTimeout(1100);
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 6000 });
  });

  test("explains blocked microphone access and offers upload instead", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    });

    await page.goto("/create/record");
    await page.getByRole("button", { name: "Start recording" }).click();

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Microphone access is off");
    await expect(alert).toContainText("upload a recording");
    await expect(page.getByRole("button", { name: "Upload a recording" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Try microphone again" })).toBeVisible();
    await expect(page.getByText("Microphone is off")).toBeVisible();

    // Upload fallback still works after the block.
    await page.locator('input[type="file"]').setInputFiles(fixture);
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("sample-voice.wav")).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview gift" })).toBeEnabled();
  });

  test("rejects an oversized or non-audio upload with a clear message", async ({ page }) => {
    await page.goto("/create/record");
    const input = page.locator('input[type="file"]');

    await input.setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not audio"),
    });
    await expect(page.getByRole("alert").first()).toContainText("doesn’t look like an audio file");
    await expect(page.getByRole("button", { name: "Preview gift" })).toBeDisabled();
  });
});
