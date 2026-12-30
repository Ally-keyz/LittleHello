import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { findMelody, PLACEHOLDER_MELODIES } from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { CreatorPassModal } from "../components/CreatorPassCard/CreatorPassModal.js";
import { GiftCard } from "../components/GiftCard/GiftCard.js";
import { ArrowRightIcon, LockIcon, SoundOnIcon } from "../components/Icons.js";
import { LottieLetterEnvelope } from "../components/LottieLetterEnvelope/LottieLetterEnvelope.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { Wordmark } from "../components/Wordmark/Wordmark.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { MELODY_PRELUDE_SECONDS } from "../lib/audio/giftMixEngine.js";
import { loadSampleVoice } from "../lib/audio/sampleVoice.js";
import { useGiftMix } from "../lib/audio/useGiftMix.js";
import { getActiveCreatorPass, type CreatorPass } from "../lib/creatorPass.js";
import { useDraft } from "../state/useDraft.js";

const SAMPLE_DEDICATION = "For you — a little something to make today feel brighter.";
/** Length of the bundled 5-second real sample voice clip. */
const SAMPLE_VOICE_MS = 5000;

function sampleMelody() {
  return (
    findMelody("placeholder-just-because-1") ??
    PLACEHOLDER_MELODIES[0] ??
    (() => {
      throw new Error("The placeholder melody catalogue is empty.");
    })()
  );
}

export function LandingPage() {
  useDocumentMeta("LittleHello — Make a little moment matter.");
  const { resetDraft } = useDraft();
  const [sampleOpen, setSampleOpen] = useState(false);
  const [sampleVoice, setSampleVoice] = useState<Blob | null>(null);
  const [samplePlayWhenReady, setSamplePlayWhenReady] = useState(false);
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [activePass, setActivePass] = useState<CreatorPass | null>(() => getActiveCreatorPass());
  const reduceMotion = useReducedMotion() ?? false;
  const melody = sampleMelody();

  // The sample uses a bundled real voice clip (never a synthetic dummy voice).
  useEffect(() => {
    let cancelled = false;
    loadSampleVoice()
      .then((blob) => {
        if (!cancelled) {
          setSampleVoice(blob);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSamplePlayWhenReady(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sampleMix = useGiftMix({
    melody,
    voice: sampleVoice ? { kind: "blob", blob: sampleVoice } : null,
    voiceVolume: 0.92,
    musicVolume: 0.36,
    durationHintMs: SAMPLE_VOICE_MS,
    voicePreludeSeconds: MELODY_PRELUDE_SECONDS,
  });
  const { unlock: unlockSample, play: playSample } = sampleMix;

  // If the clip was still loading when the user tapped, start it once ready.
  useEffect(() => {
    if (!sampleOpen || !samplePlayWhenReady || !sampleVoice) {
      return;
    }
    setSamplePlayWhenReady(false);
    void playSample();
  }, [sampleOpen, samplePlayWhenReady, sampleVoice, playSample]);

  const toggleSample = (): void => {
    if (sampleOpen) {
      sampleMix.pause();
      setSampleOpen(false);
      setSamplePlayWhenReady(false);
      return;
    }
    setSampleOpen(true);
    // Unlock the audio context inside the tap so iOS Safari allows playback.
    unlockSample();
    if (sampleVoice) {
      void playSample();
    } else {
      setSamplePlayWhenReady(true);
    }
  };

  return (
    <ScreenLayout
      id="main-content"
      header={
        <div className="flex min-h-8 w-full items-center justify-between gap-4">
          <Wordmark />
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.1em] text-ink-muted md:block">
              Voice gifts, made personal
            </span>
            <button
              type="button"
              onClick={() => setPassModalOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.06em] text-ink transition-colors hover:border-accent hover:bg-accent-soft"
            >
              <LockIcon size={13} />
              {activePass ? "Dashboard" : "Log in"}
            </button>
          </div>
        </div>
      }
    >
      <section
        className="flex flex-col gap-4 md:flex-1 md:flex-row md:items-center md:justify-between md:gap-10 lg:gap-14"
        aria-labelledby="landing-title"
      >
        <div className="flex max-w-[560px] flex-col items-start gap-3 md:flex-1 md:basis-[54%] md:gap-4">
          <p className="inline-flex items-center gap-2 font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent before:block before:h-0.5 before:w-4 before:rounded-xl before:bg-accent-fill before:content-['']">
            A voice gift, sent as a private link
          </p>
          <h1
            id="landing-title"
            className="max-w-[10em] text-[clamp(2.15rem,9.5vw,2.75rem)] font-bold leading-[0.97] tracking-[-0.05em] text-ink md:text-[clamp(2.8rem,5.2vw,4.6rem)]"
          >
            Make a little <span className="text-accent">moment</span> matter.
          </h1>
          <p className="max-w-[26em] text-[0.92rem] leading-snug tracking-[-0.01em] text-ink-muted md:text-[1.05rem]">
            Record your voice, add a melody and send it as a gift.
          </p>
          <div className="flex w-full flex-col gap-2.5 pt-1 md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-3">
            <Button
              to="/create/occasion"
              className="w-full md:w-auto md:min-w-[180px]"
              trailingIcon={<ArrowRightIcon />}
              onClick={() => resetDraft()}
            >
              Make a little moment
            </Button>
            <Button
              to="/group/create"
              className="w-full md:w-auto md:min-w-[200px]"
              variant="secondary"
            >
              Create a Group Surprise
            </Button>
            <Button
              className="w-full md:w-auto md:min-w-[160px]"
              variant="ghost"
              leadingIcon={<SoundOnIcon />}
              onClick={toggleSample}
              aria-expanded={sampleOpen}
            >
              {sampleOpen ? "Hide the sample" : "Hear a sample"}
            </Button>
          </div>
          <p className="text-[0.72rem] leading-snug text-ink-muted">
            A private link. No app, and no account — for them or for you.
          </p>
        </div>

        <div className="relative flex w-full justify-center py-1 md:flex-1 md:basis-[42%] md:justify-end md:py-4">
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[min(70vw,250px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(242,90,28,0.18)_0%,rgba(242,90,28,0.06)_44%,transparent_70%)] md:w-[min(30vw,420px)]"
            aria-hidden="true"
          />
          <LottieLetterEnvelope className="mx-auto w-[min(58vw,220px)] md:mx-0 md:w-[min(32vw,380px)]" />
        </div>
      </section>

      <AnimatePresence initial={false}>
        {sampleOpen ? (
          <motion.section
            key="sample"
            className="w-full max-w-[760px] pt-1.5 md:max-w-[880px]"
            aria-label="Sample gift"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            transition={{ duration: reduceMotion ? 0.18 : 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <span className="inline-flex items-center gap-2 font-display text-[1rem] font-semibold leading-tight tracking-[-0.025em] text-ink before:block before:h-1.5 before:w-1.5 before:rounded-full before:bg-accent-fill before:content-['']">
                A little sample
              </span>
              <span className="whitespace-nowrap font-mono text-[0.5625rem] font-medium tracking-[0.02em] text-ink-muted">
                Sample voice &amp; melody
              </span>
            </div>
            <GiftCard
              dedication={SAMPLE_DEDICATION}
              playing={sampleMix.playing}
              ended={sampleMix.ended}
              currentTimeMs={sampleMix.currentTimeMs}
              durationMs={sampleMix.durationMs}
              levels={sampleMix.levels}
              onToggle={() => void sampleMix.toggle()}
              error={sampleMix.error}
            />
          </motion.section>
        ) : null}
      </AnimatePresence>

      {passModalOpen ? (
        <CreatorPassModal
          activePass={activePass}
          onPassChange={setActivePass}
          onClose={() => setPassModalOpen(false)}
        />
      ) : null}
    </ScreenLayout>
  );
}
