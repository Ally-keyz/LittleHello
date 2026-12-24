import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONFETTI_COLOR_MAP,
  GIFT_BOX_COLOR_MAP,
  LOTTIE_PALETTE,
  PREMIUM_COLOR_MAP,
  extractLottieFillColors,
  hexToRgb,
  mixHex,
  recolorLottie,
  rgbToHex,
} from "./recolor.js";

type ColorMap = Readonly<Record<string, string>>;

function readCss(): string {
  return readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
}

function readToken(css: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!match?.[1]) {
    throw new Error(`No --${name} token in tokens.css`);
  }
  return match[1].toLowerCase();
}

function readAsset(name: string): object {
  const path = resolve(process.cwd(), "src/assets/lottie", `${name}.json`);
  return JSON.parse(readFileSync(path, "utf8")) as object;
}

const confetti = readAsset("confetti");
const giftBox = readAsset("gift-box");
const giftPremium = readAsset("gift-premium");

const assets: ReadonlyArray<{ name: string; raw: object; map: ColorMap }> = [
  { name: "confetti", raw: confetti, map: CONFETTI_COLOR_MAP },
  { name: "gift-box", raw: giftBox, map: GIFT_BOX_COLOR_MAP },
  { name: "gift-premium", raw: giftPremium, map: PREMIUM_COLOR_MAP },
];

describe("Lottie palette", () => {
  it("mirrors the light white / orange / black tokens in tokens.css", () => {
    const css = readCss();
    expect(LOTTIE_PALETTE.orange).toBe(readToken(css, "accent-fill"));
    expect(LOTTIE_PALETTE.orangeHover).toBe("#e85212");
    expect(LOTTIE_PALETTE.orangeDeep).toBe(readToken(css, "accent"));
    expect(LOTTIE_PALETTE.orangeDark).toBe(readToken(css, "accent-strong"));
    expect(LOTTIE_PALETTE.black).toBe(readToken(css, "ink"));
    expect(LOTTIE_PALETTE.white).toBe(readToken(css, "bg"));
  });
});

describe("Lottie recolouring", () => {
  it("converts and mixes hex colours predictably", () => {
    expect(hexToRgb("#f25a1c")).toEqual([242, 90, 28]);
    expect(rgbToHex([242, 90, 28])).toBe("#f25a1c");
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(() => hexToRgb("not-a-colour")).toThrow("Invalid hex colour");
  });

  it.each(assets.map((asset) => [asset.name, asset] as const))(
    "maps every solid fill in %s to the orange / black / white palette",
    (_name, asset) => {
      const before = extractLottieFillColors(asset.raw);
      const allowedTargets = new Set(Object.values(asset.map).map((value) => value.toLowerCase()));

      // Every fill in the original file has an explicit target…
      expect(Object.keys(asset.map).sort(), "map keys").toEqual(before);
      expect(before.length, "should have fill colours").toBeGreaterThan(0);

      const recoloured = recolorLottie(asset.raw, asset.map);
      const after = extractLottieFillColors(recoloured);

      // …and the result contains only colours from that map.
      for (const colour of after) {
        expect(allowedTargets.has(colour), `${asset.name} left ${colour} unmapped`).toBe(true);
      }
      // The shared module import is never mutated.
      expect(extractLottieFillColors(asset.raw)).toEqual(before);
      expect(recolorLottie(asset.raw, asset.map)).not.toBe(asset.raw);
    },
  );

  it("keeps the supplied fill counts for each animation", () => {
    expect(extractLottieFillColors(confetti)).toEqual(["#008545", "#1fd7ff", "#ff1f90", "#ff4333"]);
    expect(extractLottieFillColors(giftPremium)).toEqual([
      "#ba0800",
      "#e84715",
      "#fbb122",
      "#fe6806",
      "#ff8b21",
      "#ffca3f",
      "#ffe5a3",
    ]);
    expect(extractLottieFillColors(giftBox)).toHaveLength(28);
  });
});
