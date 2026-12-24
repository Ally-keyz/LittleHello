import { expect, type Page } from "@playwright/test";

/**
 * Mobile layout guard: no horizontal scrolling/clipping, no horizontal
 * overflow inside <main>, and every visible link/button is at least 44 px.
 */
export async function expectMobileFit(page: Page): Promise<void> {
  const report = await page.evaluate(() => {
    const viewport = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const smallTargets: string[] = [];
    const overflowers: string[] = [];

    const describe = (element: Element): string => {
      const text = (element.getAttribute("aria-label") ?? element.textContent ?? element.tagName)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 42);
      return `${element.tagName.toLowerCase()} "${text}"`;
    };

    const isVisible = (element: Element): boolean => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };

    // Content inside an overflow-hidden/clip ancestor (e.g. the full-screen
    // memory backdrop) cannot widen the page; the document scrollWidth check
    // above still catches real horizontal overflow.
    const isClippedByAncestor = (element: Element): boolean => {
      let parent = element.parentElement;
      while (parent && parent !== main && parent !== document.body) {
        const style = getComputedStyle(parent);
        if (/(hidden|clip)/.test(style.overflowX) || /(hidden|clip)/.test(style.overflowY) || /(hidden|clip)/.test(style.overflow)) {
          return true;
        }
        parent = parent.parentElement;
      }
      return false;
    };

    for (const element of Array.from(document.querySelectorAll("a[href], button"))) {
      if (element.closest("[inert]") || element.hasAttribute("disabled") || !isVisible(element)) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.height < 43.5 || rect.width < 43.5) {
        smallTargets.push(`${describe(element)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    }

    const main = document.querySelector("main");
    if (main) {
      for (const element of Array.from(main.querySelectorAll("*"))) {
        if (element.closest("[inert]") || !isVisible(element)) {
          continue;
        }
        if (isClippedByAncestor(element)) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) {
          continue;
        }
        if (rect.right > viewport + 1.5 || rect.left < -1.5) {
          overflowers.push(
            `${describe(element)} left=${Math.round(rect.left)} right=${Math.round(rect.right)} viewport=${viewport}`,
          );
        }
      }
    }

    return { viewport, scrollWidth, smallTargets, overflowers };
  });

  expect(report.scrollWidth, "document should not scroll horizontally").toBeLessThanOrEqual(
    report.viewport,
  );
  expect(report.smallTargets, "visible links and buttons should be at least 44px").toEqual([]);
  expect(
    report.overflowers.slice(0, 5),
    "visible content should stay inside the viewport",
  ).toEqual([]);
}
