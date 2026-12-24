import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("with prefers-reduced-motion the PIN opens quickly and the waveform stays still", async ({
  page,
}) => {
  await page.goto("/gift/demo");
  await expect(
    page.getByRole("heading", { level: 1, name: "Amina, someone made this for you." }),
  ).toBeVisible();

  await page.getByLabel("PIN to open").fill("1234");
  await page.getByRole("button", { name: "Open your gift" }).click();

  // No long choreography under reduced motion: the box reveal resolves quickly.
  await expect(page.getByRole("heading", { level: 1, name: "From Sam" })).toBeVisible({
    timeout: 4000,
  });
  // Audio still starts from the tap, but the waveform does not animate.
  await expect(page.getByRole("button", { name: "Pause message" })).toBeVisible({
    timeout: 4000,
  });
  const waveform = page.locator("[data-active]").first();
  await expect(waveform).toHaveAttribute("data-active", "false");
  await expect(page.getByText("Amina, someone made this for you.")).toBeHidden();
});
