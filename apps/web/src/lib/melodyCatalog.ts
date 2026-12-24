import {
  getMelodiesForOccasion,
  OCCASION_META,
  PLACEHOLDER_MELODIES,
  type MelodyDescriptor,
  type Occasion,
} from "@littlehello/shared";

/**
 * A real song preview from the demo search provider (Apple's public iTunes
 * Search API). Previews are 30-second clips and are used in this mock build
 * only; production gifts should use a licensed catalogue.
 */
export interface ExternalMelody {
  id: string;
  slug: string;
  title: string;
  artist: string;
  previewUrl: string;
  durationMs: number;
  source: "APPLE_PREVIEW";
}

export const NO_MELODY_SLUG = "none";

export interface NoMelodyOption {
  slug: typeof NO_MELODY_SLUG;
  title: string;
  source: "NONE";
}

export const NO_MELODY_OPTION: NoMelodyOption = {
  slug: NO_MELODY_SLUG,
  title: "No melody",
  source: "NONE",
};

export type MelodyOption = MelodyDescriptor | ExternalMelody | NoMelodyOption;

export function isExternalMelody(option: MelodyOption): option is ExternalMelody {
  return option.source === "APPLE_PREVIEW";
}

export function isNoMelody(option: MelodyOption): option is NoMelodyOption {
  return option.source === "NONE";
}

export function melodySubtitle(option: MelodyOption): string {
  if (isNoMelody(option)) {
    return "Voice only · no background music";
  }
  return isExternalMelody(option)
    ? `${option.artist} · 30s preview`
    : `Placeholder tone · ${option.mood}`;
}

interface ItunesTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

interface ItunesResponse {
  results?: ItunesTrack[];
}

const ITUNES_SEARCH_URL = "https://itunes.apple.com/search";
const SONG_PREVIEW_LIMIT = 12;

/** Search Apple's public iTunes catalogue for 30-second song previews. */
export async function searchSongPreviews(
  query: string,
  signal?: AbortSignal,
): Promise<ExternalMelody[]> {
  const term = query.trim();
  if (term.length < 2) {
    return [];
  }
  const url = new URL(ITUNES_SEARCH_URL);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", String(SONG_PREVIEW_LIMIT));
  url.searchParams.set("term", term);

  const response = await fetch(url.toString(), {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Song search failed with ${response.status}`);
  }
  const data = (await response.json()) as ItunesResponse;
  const seen = new Set<string>();
  const results: ExternalMelody[] = [];
  for (const track of data.results ?? []) {
    const trackId = track.trackId;
    const previewUrl = track.previewUrl;
    const title = track.trackName;
    const artist = track.artistName;
    if (
      typeof trackId !== "number" ||
      typeof previewUrl !== "string" ||
      !previewUrl.startsWith("https://") ||
      typeof title !== "string" ||
      typeof artist !== "string"
    ) {
      continue;
    }
    const id = `itunes-${trackId}`;
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    results.push({
      id,
      slug: id,
      title,
      artist,
      previewUrl,
      durationMs: typeof track.trackTimeMillis === "number" ? track.trackTimeMillis : 0,
      source: "APPLE_PREVIEW",
    });
  }
  return results;
}

/** Search all built-in placeholder tones by title, mood, key or occasion. */
export function searchPlaceholderMelodies(query: string): MelodyDescriptor[] {
  const term = query.trim().toLowerCase();
  if (!term) {
    return [];
  }
  return PLACEHOLDER_MELODIES.filter((melody) =>
    [
      melody.title,
      melody.mood,
      melody.musicalKey,
      melody.style,
      melody.occasion,
      OCCASION_META[melody.occasion].label,
    ].some((field) => field.toLowerCase().includes(term)),
  );
}

/** Safe parser for an external melody restored from session/local storage. */
export function parseStoredExternalMelody(value: unknown): ExternalMelody | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const data = value as Record<string, unknown>;
  if (
    data.source !== "APPLE_PREVIEW" ||
    typeof data.id !== "string" ||
    typeof data.slug !== "string" ||
    typeof data.title !== "string" ||
    typeof data.artist !== "string" ||
    typeof data.previewUrl !== "string" ||
    !data.previewUrl.startsWith("https://")
  ) {
    return null;
  }
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    artist: data.artist,
    previewUrl: data.previewUrl,
    durationMs: typeof data.durationMs === "number" ? data.durationMs : 0,
    source: "APPLE_PREVIEW",
  };
}

export interface MelodyGiftFields {
  melodySlug: string;
  melodyExternal?: ExternalMelody | null;
}

/**
 * Resolve the melody descriptor used for fallback synthesis and the optional
 * external preview URL used for real song playback.
 */
export function resolveGiftMelody(gift: MelodyGiftFields): {
  melody: MelodyDescriptor;
  audioUrl: string | null;
  musicEnabled: boolean;
} {
  const fallback = PLACEHOLDER_MELODIES[0];
  if (!fallback) {
    throw new Error("The placeholder melody catalogue is empty.");
  }
  if (gift.melodySlug === NO_MELODY_SLUG) {
    return { melody: fallback, audioUrl: null, musicEnabled: false };
  }
  const placeholder = PLACEHOLDER_MELODIES.find((melody) => melody.slug === gift.melodySlug);
  if (placeholder) {
    return { melody: placeholder, audioUrl: null, musicEnabled: true };
  }
  if (gift.melodyExternal && gift.melodyExternal.slug === gift.melodySlug) {
    return { melody: fallback, audioUrl: gift.melodyExternal.previewUrl, musicEnabled: true };
  }
  return { melody: fallback, audioUrl: null, musicEnabled: true };
}

/** Suggested placeholder melodies for an occasion. */
export function occasionMelodyOptions(occasion: Occasion): MelodyOption[] {
  return getMelodiesForOccasion(occasion);
}
