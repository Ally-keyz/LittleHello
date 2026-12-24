import { expect, test } from "@playwright/test";
import { expectMobileFit } from "./helpers.js";

test.describe("Mobile 360 px", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  const pages = [
    { name: "Landing", path: "/", heading: "Make a little moment matter." },
    { name: "Occasion", path: "/create/occasion", heading: "What’s the moment?" },
    { name: "Dedication", path: "/create/dedication", heading: "A few words, then your voice." },
    { name: "Record", path: "/create/record", heading: "Say it in your voice" },
    { name: "Preview", path: "/create/preview", heading: "A look before you send" },
    { name: "Plan", path: "/create/plan", heading: "Choose how to send it" },
    { name: "Share", path: "/create/share", heading: "Ready when you are." },
    { name: "Gift arrival", path: "/gift/demo", heading: "Amina, someone made this for you." },
    { name: "Management", path: "/manage/demo", heading: "For Amina" },
    {
      name: "Management unlocked preview",
      path: "/manage/demo?plan=full",
      heading: "For Amina",
      waitFor: "Play voice reply",
    },
  ] as const;

  for (const entry of pages) {
    test(`${entry.name} fits 360 px with readable, tappable controls`, async ({ page }) => {
      await page.goto(entry.path);
      await expect(page.getByRole("heading", { level: 1, name: entry.heading })).toBeVisible({
        timeout: 8000,
      });

      if ("waitFor" in entry) {
        await expect(page.getByRole("button", { name: entry.waitFor })).toBeVisible({
          timeout: 8000,
        });
      } else {
        // Let any entry transition settle before measuring the layout.
        await page.waitForTimeout(350);
      }

      await expectMobileFit(page);
    });
  }

  test("Preview keeps the exact recipient experience inside the phone column at 360 px", async ({
    page,
  }) => {
    await page.goto("/create/preview");
    await expect(page.getByRole("heading", { level: 1, name: "A look before you send" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Amina, someone made this for you." })).toBeVisible();
    await page.waitForTimeout(300);
    await expectMobileFit(page);
  });
});
