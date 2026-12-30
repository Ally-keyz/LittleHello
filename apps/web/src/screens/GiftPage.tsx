import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Button } from "../components/Button/Button.js";
import { Envelope } from "../components/Envelope/Envelope.js";
import { GroupListenMoment } from "../components/RecipientMoment/GroupListenContent.js";
import { RecipientMoment } from "../components/RecipientMoment/RecipientMoment.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import {
  API_ENABLED,
  loadGiftAudio,
  loadGiftForRecipient,
  loadGiftMix,
  verifyGiftPin,
  type PinVerificationResult,
} from "../lib/api.js";
import type { VoiceSource } from "../lib/audio/giftMixEngine.js";
import { loadSampleVoice } from "../lib/audio/sampleVoice.js";
import { DEMO_GIFT_ID } from "../lib/mock/demo.js";
import { getMockGift, recordMockGiftOpen } from "../lib/mock/store.js";
import type { Gift } from "../lib/models.js";
import { useAudioBlob } from "../lib/useAudioBlob.js";

const DEFAULT_VOICE_MS = 11_000;

/**
 * Recipient page. Loads a gift from the API (or the built-in demo / mock
 * store in tests), verifies the PIN on the server and then fetches the
 * recording with the short-lived audio token returned by that check.
 * An open is counted only when the PIN is accepted — never on page load or
 * link preview.
 */
export function GiftPage() {
  const { giftId = "" } = useParams<{ giftId: string }>();
  const isDemo = giftId === DEMO_GIFT_ID;
  const useLocal = !API_ENABLED || isDemo;
  useDocumentMeta("A little moment for you · LittleHello", true);

  const [gift, setGift] = useState<Gift | null>(() =>
    useLocal ? getMockGift(giftId) : null,
  );
  const [loading, setLoading] = useState<boolean>(!useLocal);
  const [audioToken, setAudioToken] = useState<string | null>(null);
  const [pinVerified, setPinVerified] = useState(false);

  useEffect(() => {
    let active = true;
    if (useLocal) {
      setGift(getMockGift(giftId));
      setLoading(false);
      return;
    }
    setLoading(true);
    loadGiftForRecipient(giftId)
      .then((result) => {
        if (active) {
          setGift(result);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setGift(null);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [giftId, useLocal]);

  // Local/demo recordings load immediately. API recordings stay private
  // until a successful PIN check issues an audio token. When the API rendered
  // a server-side final mix, prefer it (single premixed track with prelude and
  // ducking baked in); otherwise the browser mixes voice + melody live.
  const usePremix = !useLocal && Boolean(gift?.hasFinalMix);
  const usesBundledSample = useLocal && isDemo && Boolean(gift) && !gift?.hasStoredVoice;
  const audioKey =
    gift &&
    (useLocal
      ? gift.hasStoredVoice || isDemo
      : pinVerified && (usePremix || gift.hasStoredVoice))
      ? gift.id
      : null;
  const audio = useAudioBlob(audioKey, (id) => {
    // The built-in demo gift has no recording of its own; it plays the
    // bundled sample clip as a real audio file (never a synthetic voice).
    if (usesBundledSample) {
      return loadSampleVoice();
    }
    return usePremix
      ? loadGiftMix(id, { audioToken })
      : loadGiftAudio(id, useLocal ? {} : { audioToken });
  });

  if (loading) {
    return (
      <ScreenLayout id="main-content" header={<Wordmark />}>
        <div
          className="flex min-h-[50dvh] flex-1 flex-col items-center justify-center gap-2.5 text-center text-[0.82rem] font-medium text-ink-muted"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-2.5 w-2.5 animate-gift-loader rounded-full bg-accent-fill"
            aria-hidden="true"
          />
          Getting your gift ready…
        </div>
      </ScreenLayout>
    );
  }

  if (!gift) {
    return (
      <ScreenLayout id="main-content" theme="love" header={<Wordmark />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
          <Envelope floating={false} className="w-[min(46vw,150px)] opacity-90" />
          <h1 className="max-w-[12em] text-[clamp(1.6rem,6.5vw,2rem)] font-bold leading-tight tracking-[-0.04em] text-ink">
            This little moment isn’t available.
          </h1>
          <p className="max-w-[28em] text-[0.82rem] leading-snug text-ink-muted">
            The link may be incomplete, or the gift may have expired. You can still make one for
            someone.
          </p>
          <div className="mt-1 w-full max-w-[320px]">
            <Button to="/" fullWidth>
              Make one for someone
            </Button>
          </div>
        </div>
      </ScreenLayout>
    );
  }

  const voiceDurationMs = (gift.voiceDurationMs ?? DEFAULT_VOICE_MS) + (usePremix ? 1200 : 0);
  // Only the real recording is ever passed to the player; while it is loading
  // this stays null so no dummy voice can be heard.
  const voice: VoiceSource | null = audio.blob
    ? { kind: "blob", blob: audio.blob }
    : null;

  const handleOpen = (): void => {
    if (!useLocal) {
      return;
    }
    if (gift.id !== DEMO_GIFT_ID) {
      recordMockGiftOpen(gift.id);
    }
  };

  const handleVerifyPin = useLocal
    ? undefined
    : async (enteredPin: string): Promise<PinVerificationResult> => {
        const result = await verifyGiftPin(gift.id, enteredPin);
        if (result.ok) {
          setAudioToken(result.audioToken);
          setPinVerified(true);
        }
        return result;
      };

  const isGroupGift = gift.kind === "GROUP" && Array.isArray(gift.contributions);
  if (isGroupGift) {
    return (
      <GroupListenMoment
        key={gift.id}
        id="main-content"
        gift={gift}
        onVerifyPin={handleVerifyPin}
      />
    );
  }

  return (
    <RecipientMoment
      key={gift.id}
      id="main-content"
      gift={gift}
      voice={voice}
      durationHintMs={voiceDurationMs}
      premixed={usePremix}
      onOpen={useLocal ? handleOpen : undefined}
      onVerifyPin={handleVerifyPin}
    />
  );
}
