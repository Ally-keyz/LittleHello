import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "fixtures", "sample-voice.wav");
const REPLY_TEXT = "I can’t stop smiling. Thank you for making my whole day.";

test.describe("Sender → recipient → management", () => {
  test("creates, previews, publishes, receives a locked reply, upgrades and deletes", async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);

    // ── 1. Landing → occasion ─────────────────────────────────────────────
    await page.goto("/");
    await page.getByRole("link", { name: "Make a little moment" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "What’s the moment?" }),
    ).toBeVisible();

    await page.locator("label").filter({ hasText: "Thank you" }).click();
    await expect(page).toHaveURL(/\/create\/dedication$/);

    // ── 2. Names & dedication ─────────────────────────────────────────────
    await expect(
      page.getByRole("heading", { level: 1, name: "A few words, then your voice." }),
    ).toBeVisible();
    await page.getByLabel("Their name").fill("Amina");
    await page.getByLabel("Your name").fill("Sam");
    await page
      .getByLabel("One line for them")
      .fill("For Amina — may your day feel as bright as you make ours.");
    await page.getByRole("button", { name: "Continue" }).click();

    // ── 3. Record, upload, melody, volume ────────────────────────────────
    await expect(
      page.getByRole("heading", { level: 1, name: "Say it in your voice" }),
    ).toBeVisible();
    // The recording page takes the Thank you mood background.
    await expect(page.locator('[data-theme="thank_you"]')).toHaveCSS(
      "background-color",
      "rgb(255, 227, 138)",
    );
    await expect(page.getByRole("button", { name: "Preview gift" })).toBeDisabled();

    await page.locator('input[type="file"]').setInputFiles(fixture);
    await expect(page.getByText("Voice note ready")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("sample-voice.wav")).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview gift" })).toBeEnabled();

    await page.locator("label").filter({ hasText: "Open Window" }).click();
    await expect(
      page.locator('input[type="radio"][value="placeholder-thank-you-3"]'),
    ).toBeChecked();

    const musicSlider = page.getByLabel("Music", { exact: true });
    await expect(musicSlider).toHaveValue("35");
    await musicSlider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(musicSlider).toHaveValue("36");

    await page.getByRole("button", { name: "Preview gift" }).click();

    // ── 4. Sender preview = exact recipient experience ────────────────────
    await expect(
      page.getByRole("heading", { level: 1, name: "A look before you send" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Amina, someone made this for you." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Open your gift" }).click();

    await expect(page.getByRole("heading", { level: 2, name: "From Sam" })).toBeVisible({
      timeout: 5000,
    });
    const previewPause = page.getByRole("button", { name: "Pause message" });
    await expect(previewPause).toBeVisible({ timeout: 3000 });
    await expect(page.locator('[data-active="true"]').first()).toBeVisible();
    await expect
      .poll(async () => page.locator("article").innerText(), { timeout: 8000 })
      .toMatch(/0:0[1-5] \/ 0:0[56]/);
    await previewPause.click();
    await expect(page.getByRole("button", { name: "Play message" })).toBeVisible();

    await page.getByRole("button", { name: "Continue" }).click();

    // ── 5. Plan ───────────────────────────────────────────────────────────
    await expect(
      page.getByRole("heading", { level: 1, name: "Choose how to send it" }),
    ).toBeVisible();
    await expect(page.locator('input[type="radio"][value="FREE"]')).toBeChecked();
    await expect(page.getByText(/Replies are included on both plans/)).toBeVisible();
    await expect(page.getByText(/locked/i)).toHaveCount(0);
    await expect(page.getByText("$3", { exact: true })).toBeVisible();
    // The supplied Gift premium Lottie marks the Full moment card.
    await expect(page.locator('[data-lottie="gift-premium"]')).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    // ── 6. Email + publish ───────────────────────────────────────────────
    await expect(
      page.getByRole("heading", { level: 1, name: "Ready when you are." }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Publish my gift" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Enter your email address." }),
    ).toBeVisible();
    await page.getByLabel("Your email").fill("not-an-email");
    await page.getByRole("button", { name: "Publish my gift" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Enter a valid email address." }),
    ).toBeVisible();
    await page.getByLabel("Your email").fill("sam@example.com");
    await page.getByRole("button", { name: "Publish my gift" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Your gift is ready to share." }),
    ).toBeVisible({ timeout: 8000 });
    // The supplied Gift Box Lottie is loaded on demand for the success card.
    await expect(page.locator('[data-lottie="gift-box"]')).toBeVisible({ timeout: 6000 });

    const giftLink = await page.locator("#gift-link").inputValue();
    expect(giftLink).toMatch(/\/gift\/[0-9a-f-]{36}$/);
    expect(giftLink).not.toContain("Amina");
    expect(giftLink).not.toContain("Sam");

    const copyButton = page.getByRole("button", { name: "Copy link & PIN" });
    await copyButton.click();
    await expect(page.getByRole("button", { name: "Copied link & PIN" })).toBeVisible();
    const giftPin = (await page.locator("[data-gift-pin]").getAttribute("data-gift-pin")) ?? "";
    expect(giftPin).toMatch(/^\d{4}$/);
    await expect
      .poll(async () => page.evaluate(() => navigator.clipboard.readText()))
      .toContain(giftLink);
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain(`PIN: ${giftPin}`);

    const whatsappHref = await page
      .getByRole("link", { name: "Share on WhatsApp" })
      .getAttribute("href");
    expect(whatsappHref).toContain("https://wa.me/?text=");
    const whatsappText = decodeURIComponent(whatsappHref ?? "");
    expect(whatsappText).toContain(giftLink);
    expect(whatsappText).toContain(`PIN: ${giftPin}`);
    expect(whatsappText).not.toContain("Amina");

    const manageHref = await page
      .getByRole("link", { name: "Open management" })
      .getAttribute("href");
    expect(manageHref).toMatch(/^\/manage\/[A-Za-z0-9_-]{20,}$/);

    // Loading the gift page (without tapping the envelope) must not count as an open.
    const managePage = await context.newPage();
    await managePage.goto(`http://127.0.0.1:5173${manageHref}`);
    await expect(managePage.getByRole("heading", { level: 1, name: "For Amina" })).toBeVisible();
    await expect(
      managePage.getByRole("heading", { level: 2, name: "Not opened yet" }),
    ).toBeVisible();
    await expect(managePage.getByText("Free plan")).toBeVisible();
    await expect(managePage.getByText(/No replies yet/)).toBeVisible();
    await expect(managePage.getByText(/locked|upgrade/i)).toHaveCount(0);
    await managePage.close();

    // ── 7. Recipient experience ─────────────────────────────────────────
    await page.getByRole("link", { name: "Open the gift as Amina" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
    ).toBeVisible({ timeout: 6000 });
    await expect(page.getByText("Turn your sound on")).toBeVisible();
    // The final gift page carries the same mood background.
    await expect(page.locator('[data-mood="thank_you"]')).toHaveCSS(
      "background-color",
      "rgb(255, 227, 138)",
    );

    // No audio before the PIN: the gift screen has no pause control.
    await expect(page.getByRole("button", { name: "Pause message" })).toHaveCount(0);

    await page.getByLabel("PIN to open").fill(giftPin);
    await page.getByRole("button", { name: "Open your gift" }).click();
    await expect(page.locator('[data-lottie="gift-box"]')).toBeVisible({ timeout: 4000 });
    await expect(page.getByRole("heading", { level: 1, name: "From Sam" })).toBeVisible({
      timeout: 8000,
    });
    await expect(page.getByRole("button", { name: "Pause message" })).toBeVisible({
      timeout: 3000,
    });
    await expect
      .poll(async () => page.locator("article").innerText(), { timeout: 8000 })
      .toMatch(/0:0[1-5] \/ 0:06/);

    await expect(page.getByText(/upgrade/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reply with your voice" })).toBeVisible();

    await page.getByRole("button", { name: "Write a note instead" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Reply to Sam" })).toBeVisible();
    await expect(
      page.getByText("Sam will receive this as soon as you send it."),
    ).toBeVisible();

    await page.getByLabel("Your note").fill(REPLY_TEXT);
    await page.getByRole("button", { name: "Send note" }).click();
    await expect(page.getByText("Sending your reply…")).toBeVisible();
    await expect(page.getByText("Your reply is on its way.")).toBeVisible({ timeout: 4000 });
    await expect(page.getByText("Sam can open it from their private link.")).toBeVisible();

    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Reply with your voice" })).toBeVisible();

    // ── 8. Management: opened + reply visible for free ──────────────────
    await page.goto(`http://127.0.0.1:5173${manageHref}`);
    await expect(page.getByRole("heading", { level: 1, name: "For Amina" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Opened" })).toBeVisible();
    await expect(page.getByText(REPLY_TEXT)).toBeVisible({ timeout: 4000 });
    await expect(page.getByText("Free plan")).toBeVisible();
    await expect(page.getByText(/upgrade|locked/i)).toHaveCount(0);

    // ── 9. Delete: gift link stops working, nothing personal leaks ───────
    await page.getByRole("button", { name: "Delete this moment" }).click();
    await expect(page.getByRole("heading", { level: 3, name: "Delete for good?" })).toBeVisible();
    await page.getByRole("button", { name: "Yes, delete forever" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "This moment has been deleted." }),
    ).toBeVisible();

    await page.goto(giftLink);
    await expect(
      page.getByRole("heading", { level: 1, name: "This little moment isn’t available." }),
    ).toBeVisible();
    const unavailableHtml = await page.content();
    expect(unavailableHtml).not.toContain("Amina");
    expect(unavailableHtml).not.toContain(REPLY_TEXT);
  });
});
