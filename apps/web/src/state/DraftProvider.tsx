import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { getMelodiesForOccasion } from "@littlehello/shared";
import { NO_MELODY_SLUG } from "../lib/melodyCatalog.js";
import { DraftContext, type DraftContextValue, type GiftDraft } from "./draftContext.js";
import {
  clearPersistedDraft,
  createEmptyDraft,
  defaultMelodySlug,
  loadPersistedDraft,
  persistDraft,
} from "./draftPersistence.js";

/** Holds the in-progress gift across the mock sender flow. */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<GiftDraft>(() => loadPersistedDraft());

  useEffect(() => {
    persistDraft(draft);
  }, [draft]);

  const updateDraft = useCallback<DraftContextValue["updateDraft"]>((patch) => {
    setDraft((previous) => {
      const next: GiftDraft = { ...previous, ...patch };
      if (patch.occasion !== undefined) {
        const melodies = getMelodiesForOccasion(patch.occasion);
        const external = patch.melodyExternal ?? next.melodyExternal;
        const usingExternal = external !== null && next.melodySlug === external.slug;
        const usingNone = next.melodySlug === NO_MELODY_SLUG;
        if (!usingExternal && !usingNone && !melodies.some((melody) => melody.slug === next.melodySlug)) {
          next.melodySlug = defaultMelodySlug(patch.occasion);
          next.melodyExternal = null;
        }
      }
      if (patch.musicVolume !== undefined) {
        next.musicVolume = Math.min(1, Math.max(0, patch.musicVolume));
      }
      if (patch.voiceVolume !== undefined) {
        next.voiceVolume = Math.min(1, Math.max(0, patch.voiceVolume));
      }
      return next;
    });
  }, []);

  const setAudio = useCallback<DraftContextValue["setAudio"]>((audio) => {
    setDraft((previous) => ({ ...previous, audio }));
  }, []);

  const resetDraft = useCallback((): void => {
    setDraft((previous) => {
      if (previous.audio) {
        URL.revokeObjectURL(previous.audio.url);
      }
      return createEmptyDraft();
    });
    clearPersistedDraft();
  }, []);

  const value = useMemo<DraftContextValue>(
    () => ({ draft, updateDraft, setAudio, resetDraft }),
    [draft, updateDraft, setAudio, resetDraft],
  );

  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}
