import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { OCCASION_MOODS } from "../lib/occasionMood.js";

/**
 * Guards the light palette in tokens.css against WCAG AA regressions:
 * 4.5:1 for text, 3:1 for control boundaries.
 */
function parseBlock(css: string, selector: RegExp): Record<string, string> {
  const match = selector.exec(css);
  if (!match?.[1]) {
    throw new Error(`Could not find block for ${selector}`);
  }
  const body = match[1].replace(/\/\*[\s\S]*?\*\//g, "");
  const variables: Record<string, string> = {};
  for (const line of body.split(";")) {
    const [name, value] = line.split(":").map((part) => part.trim());
    if (name?.startsWith("--") && value && /^#[0-9a-fA-F]{6}$/.test(value)) {
      variables[name.slice(2)] = value.toLowerCase();
    }
  }
  return variables;
}

function channel(hex: string, index: number): number {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
}

function luminance(hex: string): number {
  const [r, g, b] = [0, 1, 2].map((index) => {
    const value = channel(hex, index);
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const css = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const root = parseBlock(css, /:root\s*\{([\s\S]*?)\}/);

describe("design token contrast (WCAG AA)", () => {
  it("uses the white / orange / black palette for the core tokens", () => {
    expect(root.bg).toBe("#ffffff");
    expect(root.paper).toBe("#faf7f4");
    expect(root.surface).toBe("#ffffff");
    expect(root.ink).toBe("#0b0908");
    expect(root["ink-muted"]).toBe("#6b5e57");
    expect(root.accent).toBe("#c2410c");
    expect(root["accent-fill"]).toBe("#f25a1c");
    expect(root["accent-strong"]).toBe("#9e3409");
    expect(root["accent-soft"]).toBe("#fff1e8");
    expect(root.border).toBe("#e7dcd5");
    expect(root["border-strong"]).toBe("#8f8078");
  });

  it("keeps accent text, filled buttons and tints readable", () => {
    const accent = root.accent!;
    const strong = root["accent-strong"]!;
    const soft = root["accent-soft"]!;
    const fill = root["accent-fill"]!;

    expect(contrast(accent, root.bg!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(accent, root.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(strong, root.bg!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(strong, soft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root.ink!, soft)).toBeGreaterThanOrEqual(4.5);
    // Black text sits on the bright orange fill.
    expect(contrast(root.ink!, fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(soft, root.ink!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps body, muted, semantic and error/success text readable", () => {
    expect(contrast(root.ink!, root.bg!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root.ink!, root.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root["ink-muted"]!, root.bg!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root["ink-muted"]!, root.paper!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root.danger!, root["danger-soft"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root.success!, root["success-soft"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(root["accent-strong"]!, root["accent-soft"]!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps every occasion mood background readable with black ink", () => {
    const moodInk = "#3a2e28";
    for (const mood of Object.values(OCCASION_MOODS)) {
      expect(contrast("#0b0908", mood.bg), `ink on ${mood.bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(moodInk, mood.bg), `muted on ${mood.bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(mood.accent, mood.bg), `accent on ${mood.bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast("#0b0908", mood.fill), `button text on ${mood.fill}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(mood.strong, mood.soft), `strong on ${mood.soft}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(mood.borderStrong, mood.bg), `border on ${mood.bg}`).toBeGreaterThanOrEqual(3);
      expect(contrast(mood.borderStrong, "#ffffff"), `border on white`).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps control boundaries at 3:1 or better against white and paper", () => {
    expect(contrast(root["border-strong"]!, root.bg!)).toBeGreaterThanOrEqual(3);
    expect(contrast(root["border-strong"]!, root.paper!)).toBeGreaterThanOrEqual(3);
  });
});
