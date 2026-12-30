import { z } from "zod";

export const GIFT_TEMPLATES = [
  "classic",
  "love_letter",
  "music_player",
  "memory_scrapbook",
  "luxury_gift",
  "celebration",
] as const;

export type GiftTemplate = (typeof GIFT_TEMPLATES)[number];

export const giftTemplateSchema = z.enum(GIFT_TEMPLATES, {
  error: "Choose a gift style.",
});

export interface GiftTemplateMeta {
  id: GiftTemplate;
  label: string;
  description: string;
  badge: string;
  accentHex: string;
  surfaceHex: string;
  inkHex: string;
}

export const GIFT_TEMPLATE_META: Record<GiftTemplate, GiftTemplateMeta> = {
  classic: {
    id: "classic",
    label: "Classic",
    description: "Clean LittleHello voice card with hanging memory tags.",
    badge: "Default",
    accentHex: "#f25a1c",
    surfaceHex: "#ffffff",
    inkHex: "#0b0908",
  },
  love_letter: {
    id: "love_letter",
    label: "Love Letter",
    description: "Warm paper letter, wax seal stamp & handwritten dedication.",
    badge: "Romantic",
    accentHex: "#c2410c",
    surfaceHex: "#fdf6ec",
    inkHex: "#2d1e17",
  },
  music_player: {
    id: "music_player",
    label: "Music Player",
    description: "Spinning vinyl record, album cover & live audio waveform.",
    badge: "Audio",
    accentHex: "#f25a1c",
    surfaceHex: "#181412",
    inkHex: "#faf7f4",
  },
  memory_scrapbook: {
    id: "memory_scrapbook",
    label: "Memory Scrapbook",
    description: "Polaroid photo collage, taped notes & voice memo keepsake.",
    badge: "Photos",
    accentHex: "#e0531f",
    surfaceHex: "#f8f1e7",
    inkHex: "#1c1612",
  },
  luxury_gift: {
    id: "luxury_gift",
    label: "Luxury Gift",
    description: "Midnight obsidian finish with refined gold details.",
    badge: "Premium",
    accentHex: "#d4af37",
    surfaceHex: "#12100e",
    inkHex: "#f9f3e3",
  },
  celebration: {
    id: "celebration",
    label: "Celebration",
    description: "Festive confetti, lively colors & joyful occasion accents.",
    badge: "Festive",
    accentHex: "#f25a1c",
    surfaceHex: "#fff7ed",
    inkHex: "#14100d",
  },
};

export function isGiftTemplate(value: unknown): value is GiftTemplate {
  return typeof value === "string" && (GIFT_TEMPLATES as readonly string[]).includes(value);
}

/** Falls back to "classic" for legacy gifts published before templates existed. */
export function resolveGiftTemplate(value: unknown): GiftTemplate {
  return isGiftTemplate(value) ? value : "classic";
}
