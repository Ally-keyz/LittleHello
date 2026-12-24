/**
 * Palette used to recolour the supplied Lottie animations for LittleHello's
 * white / deep-orange / black design. Core values mirror tokens.css (a unit
 * test keeps them in sync).
 */
export const LOTTIE_PALETTE = {
  orange: "#f25a1c",
  orangeHover: "#e85212",
  orangeDeep: "#c2410c",
  orangeDark: "#9e3409",
  orangeBright: "#ff8a55",
  black: "#0b0908",
  blackSoft: "#1a1614",
  warmWhite: "#fff7f1",
  white: "#ffffff",
} as const;

export type Rgb = [number, number, number];

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(`Invalid hex colour: ${hex}`);
  }
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

export function rgbToHex([red, green, blue]: Rgb): string {
  return `#${[red, green, blue]
    .map((channel) => clampChannel(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Mix two hex colours; `amount` 0 returns `from`, 1 returns `to`. */
export function mixHex(from: string, to: string, amount: number): string {
  const t = Math.max(0, Math.min(1, amount));
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]);
}

type LottieRecord = Record<string, unknown>;

function isRecord(value: unknown): value is LottieRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Visit every static solid fill (`"ty": "fl"`) in a Lottie object. All three
 * supplied animations use static solid fills only (no gradients or keyframed
 * colours), so recolouring never touches timing or geometry.
 */
function forEachSolidFill(
  value: unknown,
  visit: (channels: number[], hex: string) => void,
): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      forEachSolidFill(item, visit);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  if (value.ty === "fl" && isRecord(value.c) && Array.isArray(value.c.k)) {
    const channels = value.c.k;
    if (
      channels.length >= 3 &&
      typeof channels[0] === "number" &&
      typeof channels[1] === "number" &&
      typeof channels[2] === "number"
    ) {
      const hex = rgbToHex([
        channels[0] * 255,
        channels[1] * 255,
        channels[2] * 255,
      ]);
      visit(channels, hex);
    }
  }
  for (const child of Object.values(value)) {
    forEachSolidFill(child, visit);
  }
}

/** Unique solid-fill colours in a Lottie object, lowercase hex. */
export function extractLottieFillColors(animation: object): string[] {
  const colors = new Set<string>();
  forEachSolidFill(animation, (_channels, hex) => colors.add(hex));
  return [...colors].sort();
}

/**
 * Returns a recoloured deep copy of a Lottie animation. The original object is
 * never mutated (it is a shared module import). Colours missing from the map
 * are left untouched.
 */
export function recolorLottie<T extends object>(
  animation: T,
  colorMap: Readonly<Record<string, string>>,
): T {
  const clone = JSON.parse(JSON.stringify(animation)) as unknown;
  const lookup = new Map<string, string>();
  for (const [from, to] of Object.entries(colorMap)) {
    lookup.set(from.toLowerCase(), to.toLowerCase());
  }

  forEachSolidFill(clone, (channels, hex) => {
    const replacement = lookup.get(hex);
    if (!replacement) {
      return;
    }
    const [red, green, blue] = hexToRgb(replacement);
    channels[0] = red / 255;
    channels[1] = green / 255;
    channels[2] = blue / 255;
  });

  return clone as T;
}

/** Confetti: original cyan / pink / red / green → orange, black and peach. */
export const CONFETTI_COLOR_MAP: Readonly<Record<string, string>> = {
  "#1fd7ff": LOTTIE_PALETTE.orange,
  "#ff1f90": LOTTIE_PALETTE.black,
  "#ff4333": LOTTIE_PALETTE.orangeDeep,
  "#008545": "#ffb38a",
};

/** Full moment gift mark: orange box, black ribbon and stars, peach lid. */
export const PREMIUM_COLOR_MAP: Readonly<Record<string, string>> = {
  "#ffe5a3": LOTTIE_PALETTE.black,
  "#fe6806": LOTTIE_PALETTE.black,
  "#ff8b21": "#2a211d",
  "#ffca3f": "#ffb38a",
  "#ba0800": LOTTIE_PALETTE.orangeDeep,
  "#fbb122": LOTTIE_PALETTE.orange,
  "#e84715": LOTTIE_PALETTE.black,
};

/** Gift box reveal: orange box and stars-field wrapping with black ribbons and details. */
export const GIFT_BOX_COLOR_MAP: Readonly<Record<string, string>> = {
  // Whites and cool highlights → warm whites
  "#edf3ff": LOTTIE_PALETTE.warmWhite,
  "#f7feff": LOTTIE_PALETTE.white,
  "#ffffff": LOTTIE_PALETTE.white,

  // Gold ribbons, lid and stars → black and charcoal
  "#f7d245": LOTTIE_PALETTE.black,
  "#ffbe32": LOTTIE_PALETTE.blackSoft,
  "#fad843": "#2e2520",
  "#e09544": "#2e2520",
  "#c37728": "#3c302a",
  "#eda328": LOTTIE_PALETTE.blackSoft,
  "#e88021": "#2a211d",
  "#936037": "#45372f",

  // Box body (reds) → deep orange scale
  "#ff1522": LOTTIE_PALETTE.orange,
  "#db3e3e": LOTTIE_PALETTE.orange,
  "#ed2020": LOTTIE_PALETTE.orange,
  "#db2323": LOTTIE_PALETTE.orangeHover,
  "#c40c0c": LOTTIE_PALETTE.orangeDeep,
  "#be1622": LOTTIE_PALETTE.orangeHover,
  "#d70008": LOTTIE_PALETTE.orangeDeep,
  "#ad0c0c": LOTTIE_PALETTE.orangeDark,
  "#8c0c0c": "#8a2a08",
  "#770505": "#6f2206",

  // Purple, greens and blues → black, orange and peach ornaments
  "#662483": LOTTIE_PALETTE.blackSoft,
  "#008d36": "#ffb38a",
  "#388747": LOTTIE_PALETTE.orangeDark,
  "#006633": LOTTIE_PALETTE.orangeDeep,
  "#d5f0d8": "#ffe4d4",
  "#2ae7ff": LOTTIE_PALETTE.black,
  "#0000ff": LOTTIE_PALETTE.blackSoft,
};
