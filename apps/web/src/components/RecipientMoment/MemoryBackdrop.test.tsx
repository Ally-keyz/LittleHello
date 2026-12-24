import { describe, expect, it } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryBackdrop } from "./MemoryBackdrop.js";

describe("MemoryBackdrop", () => {
  it("keeps photos hidden until visible, starts at the upper-right slot, and fades them in", async () => {
    const { rerender } = render(
      <MemoryBackdrop
        images={["/api/v1/images/photo-1", "/api/v1/images/photo-2"]}
        visible={false}
        reduceMotion={false}
      />,
    );

    const backdrop = document.querySelector('[data-memory-backdrop="true"]');
    expect(backdrop?.className).toContain("absolute inset-0");
    expect(backdrop?.className).toContain("overflow-hidden");
    expect(backdrop?.getAttribute("aria-hidden")).toBe("true");

    const photos = document.querySelectorAll<HTMLImageElement>('[data-memory-photo="true"]');
    expect(photos).toHaveLength(2);
    expect(Array.from(photos).every((photo) => photo.dataset.memoryVisible === "false")).toBe(true);

    // First photo is anchored at the upper-right orbit slot (angle -30°),
    // and photos use the large borderless full-screen style.
    const firstSlot = photos[0]?.parentElement;
    expect(parseFloat(firstSlot?.style.left ?? "0")).toBeGreaterThan(85);
    expect(parseFloat(firstSlot?.style.top ?? "0")).toBeCloseTo(33, 0);
    expect(photos[0]?.className).toContain("w-[64vw]");
    expect(photos[0]?.className).not.toContain("border");

    rerender(
      <MemoryBackdrop
        images={["/api/v1/images/photo-1", "/api/v1/images/photo-2"]}
        visible
        reduceMotion={false}
      />,
    );

    await waitFor(() => {
      const visiblePhotos = document.querySelectorAll<HTMLImageElement>(
        '[data-memory-photo="true"]',
      );
      expect(
        Array.from(visiblePhotos).every((photo) => photo.dataset.memoryVisible === "true"),
      ).toBe(true);
    });
    expect(document.querySelector('[data-memory-backdrop="true"]')?.getAttribute("aria-hidden")).toBe(
      "false",
    );
    await waitFor(
      () => {
        const visiblePhotos = document.querySelectorAll<HTMLImageElement>(
          '[data-memory-photo="true"]',
        );
        expect(Number(getComputedStyle(visiblePhotos[0]!).opacity)).toBeGreaterThan(0.5);
      },
      { timeout: 2500 },
    );
  });
});
