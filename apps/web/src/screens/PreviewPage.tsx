import { useMemo } from "react";
import { useNavigate } from "react-router";
import { Button } from "../components/Button/Button.js";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import { RecipientMoment } from "../components/RecipientMoment/RecipientMoment.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import type { VoiceSource } from "../lib/audio/giftMixEngine.js";
import { addDays } from "../lib/format.js";
import type { Gift } from "../lib/models.js";
import { displayNames } from "../state/draftDisplay.js";
import { useDraft } from "../state/useDraft.js";

const PLACEHOLDER_VOICE_MS = 11_000;

export function PreviewPage() {
  useDocumentMeta("Preview your gift · LittleHello", true);
  const navigate = useNavigate();
  const { draft } = useDraft();
  const names = displayNames(draft);
  const hasAudio = draft.audio !== null;
  const imageUrls = draft.images.map((image) => image.url);

  const previewGift = useMemo<Gift>(() => {
    const now = new Date();
    return {
      id: "preview",
      managementToken: "",
      pin: "0000",
      occasion: draft.occasion,
      plan: draft.plan,
      recipientName: names.recipientName,
      senderName: names.senderName,
      dedication: names.dedication,
      senderEmail: draft.senderEmail,
      melodySlug: draft.melodySlug,
      melodyExternal: draft.melodyExternal,
      musicVolume: draft.musicVolume,
      voiceVolume: draft.voiceVolume,
      createdAt: now.toISOString(),
      publishedAt: now.toISOString(),
      expiresAt: addDays(now, 30).toISOString(),
      firstOpenedAt: null,
      lastOpenedAt: null,
      openCount: 0,
      upgradedAt: null,
      voiceDurationMs: draft.audio?.durationMs ?? PLACEHOLDER_VOICE_MS,
      hasStoredVoice: hasAudio,
      images: imageUrls,
    };
  }, [
    draft.occasion,
    draft.plan,
    draft.senderEmail,
    draft.melodySlug,
    draft.melodyExternal,
    draft.musicVolume,
    draft.voiceVolume,
    draft.audio?.durationMs,
    imageUrls,
    hasAudio,
    names.recipientName,
    names.senderName,
    names.dedication,
  ]);

  const voice: VoiceSource = draft.audio
    ? { kind: "blob", blob: draft.audio.blob }
    : { kind: "placeholder", durationSec: PLACEHOLDER_VOICE_MS / 1000 };

  return (
    <ScreenLayout
      id="main-content"
      theme={draft.occasion}
      header={<FlowHeader backTo="/create/record" backLabel="Record" step={4} />}
      footer={
        <Button fullWidth onClick={() => navigate("/create/plan")}>
          Continue
        </Button>
      }
    >
      <div className="flex max-w-[680px] flex-col gap-1.5">
        <h1 className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]">
          A look before you send
        </h1>
        <p className="max-w-[38em] text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
          This is what {names.recipientName} will open after entering their PIN. Tap the envelope to
          hear your voice with the melody dipping underneath.
        </p>
      </div>

      {!hasAudio ? (
        <p
          className="max-w-[640px] rounded-xl border border-border bg-paper px-3 py-2 text-[0.72rem] leading-snug text-ink-muted"
          role="note"
        >
          There’s no recording in this browser session, so this preview uses a soft placeholder
          voice. Go back to add yours before you send.
        </p>
      ) : null}

      <div className="mt-1 w-full">
        <RecipientMoment
          gift={previewGift}
          voice={voice}
          durationHintMs={draft.audio?.durationMs ?? PLACEHOLDER_VOICE_MS}
          embedded
          mode="preview"
          headingLevel={2}
        />
      </div>
    </ScreenLayout>
  );
}
