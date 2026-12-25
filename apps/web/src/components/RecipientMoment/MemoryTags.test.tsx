import { describe, expect, it } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryTags } from "./MemoryTags.js";

describe("MemoryTags", () => {
  it("hangs clear borderless photos from the voice note, hidden until visible, then fades them in", async () => {
    const { rerender } = render(
      <MemoryTags
        images={["/api/v1/images/photo-1", "/api/v1/images/photo-2"]}
        visible={false}
        reduceMotion={false}
      />,
    );

    const tags = document.querySelector('[data-memory-tags="true"]');
    expect(tags?.className).toContain("-mt-4");
    expect(tags?.getAttribute("aria-hidden")).toBe("true");
    // Only the photo wrappers live inside — no fog/scrim overlays.
    expect(tags?.children).toHaveLength(2);

    const photos = document.querySelectorAll<HTMLImageElement>('[data-memory-photo="true"]');
    expect(photos).toHaveLength(2);
    expect(Array.from(photos).every((photo) => photo.dataset.memoryVisible === "false")).toBe(true);

    // First tag hangs from the left slot of two (18%) with a 14px drop.
    const firstSlot = photos[0]?.parentElement?.parentElement;
    expect(parseFloat(firstSlot?.style.left ?? "0")).toBeCloseTo(18, 0);
    const firstFigure = photos[0]?.parentElement as HTMLElement | null;
    expect(firstFigure?.style.marginTop).toBe("14px");
    expect(photos[0]?.className).toContain("w-[28vw]");
    expect(photos[0]?.className).not.toContain("border");

    rerender(
      <MemoryTags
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
    expect(document.querySelector('[data-memory-tags="true"]')?.getAttribute("aria-hidden")).toBe(
      "false",
    );
    await waitFor(
      () => {
        const visiblePhotos = document.querySelectorAll<HTMLImageElement>(
          '[data-memory-photo="true"]',
        );
        expect(Number(getComputedStyle(visiblePhotos[0]!).opacity)).toBeGreaterThan(0.8);
      },
      { timeout: 2500 },
    );
  });

  it("uses a single centred tag when only one photo is attached", () => {
    render(<MemoryTags images={["/api/v1/images/only"]} visible reduceMotion />);
    const photo = document.querySelector<HTMLImageElement>('[data-memory-photo="true"]');
    const slot = photo?.parentElement?.parentElement;
    expect(parseFloat(slot?.style.left ?? "0")).toBe(50);
  });
});
