import type { ReactNode } from "react";
import type { GiftMixController } from "../../../lib/audio/useGiftMix.js";
import type { Gift } from "../../../lib/models.js";

/**
 * Shared contract implemented by every recipient viewing template.
 * All audio playback goes through the single `mix` controller passed from
 * `RecipientMoment` — templates never duplicate audio engine logic.
 */
export interface RecipientTemplateProps {
  gift: Gift;
  mix: GiftMixController;
  embedded: boolean;
  live: boolean;
  branded: boolean;
  occasionLabel: string;
  Heading: "h1" | "h2";
  memoryImages: string[];
  memoryVisible: boolean;
  reduceMotion: boolean;
  header: ReactNode;
  replyContent: ReactNode;
  makeOneLink: ReactNode;
  panelOpen: boolean;
}
