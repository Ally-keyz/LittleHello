export type PaintThemeId =
  | "pink"
  | "white"
  | "black"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "teal"
  | "blue"
  | "purple";

export interface PaintTheme {
  id: PaintThemeId;
  name: string;
  color: string;
  angle: number;
  onColor: string;
  dark?: boolean;
  tokens: Readonly<Record<string, string>>;
}

const BASE_LIGHT_TOKENS = {
  "--color-paper": "#faf7f4",
  "--color-surface": "#ffffff",
  "--color-ink": "#0b0908",
  "--color-on-accent": "#0b0908",
  "--color-danger": "#3b0707",
  "--color-danger-soft": "#ffe4e1",
  "--color-success": "#052411",
  "--color-success-soft": "#e6f4ec",
} as const;

export const PAINT_THEMES: readonly PaintTheme[] = [
  {
    id: "pink",
    name: "Pink",
    color: "#ff8ac9",
    angle: -18,
    onColor: "#3d1028",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#ff9fd4",
      "--color-surface-raised": "#ffe3f3",
      "--color-surface-soft": "#ffe3f3",
      "--color-ink-muted": "#3d1c2e",
      "--color-border": "#efc0da",
      "--color-border-strong": "#861a54",
      "--color-accent": "#861a54",
      "--color-accent-strong": "#6e1344",
      "--color-accent-soft": "#ffe3f3",
      "--color-focus-ring": "#861a54",
    },
  },
  {
    id: "white",
    name: "White",
    color: "#ffffff",
    angle: 18,
    onColor: "#2a1c12",
    tokens: {},
  },
  {
    id: "black",
    name: "Black",
    color: "#1c191a",
    angle: 54,
    onColor: "#ffffff",
    dark: true,
    tokens: {
      "--color-bg": "#171415",
      "--color-paper": "#211e1f",
      "--color-surface": "#242122",
      "--color-surface-raised": "#1f1c1d",
      "--color-surface-soft": "#2c2929",
      "--color-ink": "#fdf7f2",
      "--color-ink-muted": "#d6c9c1",
      "--color-border": "#453e40",
      "--color-border-strong": "#9b8f8b",
      "--color-accent": "#ffb38a",
      "--color-accent-fill": "#f25a1c",
      "--color-accent-fill-hover": "#ff6e33",
      "--color-accent-strong": "#ffd0b5",
      "--color-accent-soft": "#3a241a",
      "--color-on-accent": "#0b0908",
      "--color-focus-ring": "#ffb38a",
      "--color-danger": "#ff9a8c",
      "--color-danger-soft": "#3c1f1c",
      "--color-success": "#6fe0a8",
      "--color-success-soft": "#173326",
    },
  },
  {
    id: "red",
    name: "Red",
    color: "#f1415e",
    angle: 90,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#ff6b81",
      "--color-surface-raised": "#ffe3e7",
      "--color-surface-soft": "#ffe3e7",
      "--color-ink-muted": "#3d111a",
      "--color-border": "#f0b9c1",
      "--color-border-strong": "#5c0f1c",
      "--color-accent": "#5c0f1c",
      "--color-accent-strong": "#470b15",
      "--color-accent-soft": "#ffe3e7",
      "--color-focus-ring": "#5c0f1c",
    },
  },
  {
    id: "orange",
    name: "Orange",
    color: "#f58a3a",
    angle: 126,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#ff9f4d",
      "--color-surface-raised": "#fff0de",
      "--color-surface-soft": "#fff0de",
      "--color-ink-muted": "#3d2209",
      "--color-border": "#f0c9a4",
      "--color-border-strong": "#6b2f00",
      "--color-accent": "#6b2f00",
      "--color-accent-strong": "#542400",
      "--color-accent-soft": "#fff0de",
      "--color-focus-ring": "#6b2f00",
    },
  },
  {
    id: "yellow",
    name: "Yellow",
    color: "#f7c948",
    angle: 162,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#ffd84d",
      "--color-surface-raised": "#fff7d6",
      "--color-surface-soft": "#fff7d6",
      "--color-ink-muted": "#3d3008",
      "--color-border": "#ead688",
      "--color-border-strong": "#5e4200",
      "--color-accent": "#5e4200",
      "--color-accent-strong": "#4a3400",
      "--color-accent-soft": "#fff7d6",
      "--color-focus-ring": "#5e4200",
    },
  },
  {
    id: "green",
    name: "Green",
    color: "#2fbf71",
    angle: 198,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#58d98c",
      "--color-surface-raised": "#e2f9ec",
      "--color-surface-soft": "#e2f9ec",
      "--color-ink-muted": "#113322",
      "--color-border": "#a5e0bb",
      "--color-border-strong": "#0c4f2a",
      "--color-accent": "#0c4f2a",
      "--color-accent-strong": "#093f21",
      "--color-accent-soft": "#e2f9ec",
      "--color-focus-ring": "#0c4f2a",
    },
  },
  {
    id: "teal",
    name: "Teal",
    color: "#1eb8c4",
    angle: 234,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#45cfd9",
      "--color-surface-raised": "#e0f8fa",
      "--color-surface-soft": "#e0f8fa",
      "--color-ink-muted": "#0c333a",
      "--color-border": "#9fe0e5",
      "--color-border-strong": "#074a52",
      "--color-accent": "#074a52",
      "--color-accent-strong": "#063d44",
      "--color-accent-soft": "#e0f8fa",
      "--color-focus-ring": "#074a52",
    },
  },
  {
    id: "blue",
    name: "Blue",
    color: "#3d7bfa",
    angle: 270,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#5c8dff",
      "--color-surface-raised": "#e5edff",
      "--color-surface-soft": "#e5edff",
      "--color-ink-muted": "#101f45",
      "--color-border": "#b0c4f5",
      "--color-border-strong": "#0c225e",
      "--color-accent": "#0c225e",
      "--color-accent-strong": "#091a48",
      "--color-accent-soft": "#e5edff",
      "--color-focus-ring": "#0c225e",
    },
  },
  {
    id: "purple",
    name: "Purple",
    color: "#8557f5",
    angle: 306,
    onColor: "#0b0908",
    tokens: {
      ...BASE_LIGHT_TOKENS,
      "--color-bg": "#9a6dff",
      "--color-surface-raised": "#f0e7ff",
      "--color-surface-soft": "#f0e7ff",
      "--color-ink-muted": "#211443",
      "--color-border": "#c9b4f5",
      "--color-border-strong": "#240d50",
      "--color-accent": "#240d50",
      "--color-accent-strong": "#1b093e",
      "--color-accent-soft": "#f0e7ff",
      "--color-focus-ring": "#240d50",
    },
  },
];

export const DEFAULT_PAINT_THEME_ID: PaintThemeId = "white";

const STORAGE_KEY = "littlehello.paint-theme.v1";

const RAW_ALIASES: Record<string, string> = {
  "--color-bg": "--bg",
  "--color-surface": "--surface",
  "--color-paper": "--paper",
  "--color-ink": "--ink",
  "--color-ink-muted": "--ink-muted",
  "--color-accent": "--accent",
  "--color-accent-fill": "--accent-fill",
  "--color-accent-strong": "--accent-strong",
  "--color-accent-soft": "--accent-soft",
  "--color-border": "--border",
  "--color-border-strong": "--border-strong",
  "--color-danger": "--danger",
  "--color-danger-soft": "--danger-soft",
  "--color-success": "--success",
  "--color-success-soft": "--success-soft",
  "--color-focus-ring": "--focus-ring",
};

const ALL_THEME_VARS = Array.from(
  new Set(
    PAINT_THEMES.flatMap((theme) =>
      Object.keys(theme.tokens).flatMap((name) => {
        const alias = RAW_ALIASES[name];
        return alias ? [name, alias] : [name];
      }),
    ),
  ),
);

const THEME_IDS = new Set<string>(PAINT_THEMES.map((theme) => theme.id));

export function isPaintThemeId(value: string | null): value is PaintThemeId {
  return value !== null && THEME_IDS.has(value);
}

export function getPaintTheme(id: PaintThemeId): PaintTheme {
  return PAINT_THEMES.find((theme) => theme.id === id) ?? PAINT_THEMES[1]!;
}

export function readStoredPaintTheme(): PaintThemeId {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isPaintThemeId(stored) ? stored : DEFAULT_PAINT_THEME_ID;
  } catch {
    return DEFAULT_PAINT_THEME_ID;
  }
}

export function persistPaintTheme(id: PaintThemeId): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    return;
  }
}

let shiftTimer: number | undefined;

export function applyPaintTheme(
  id: PaintThemeId,
  options: { animate?: boolean } = {},
): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  const theme = getPaintTheme(id);

  for (const name of ALL_THEME_VARS) {
    root.style.removeProperty(name);
  }
  for (const [name, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(name, value);
    const alias = RAW_ALIASES[name];
    if (alias) {
      root.style.setProperty(alias, value);
    }
  }

  root.dataset.paintTheme = theme.id;
  root.style.colorScheme = theme.dark ? "dark" : "";

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme.tokens["--color-bg"] ?? "#ffffff";
  }

  if (options.animate && typeof window !== "undefined") {
    root.classList.add("paint-theme-shift");
    window.clearTimeout(shiftTimer);
    shiftTimer = window.setTimeout(() => {
      root.classList.remove("paint-theme-shift");
    }, 640);
  }
}

export function applyStoredPaintTheme(): void {
  applyPaintTheme(readStoredPaintTheme());
}
