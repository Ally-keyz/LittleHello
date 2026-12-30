import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Link } from "react-router";
import { resolveGiftTemplate } from "@littlehello/shared";
import type { GiftMixController } from "../../lib/audio/useGiftMix.js";
import { cx } from "../../lib/cx.js";
import type { Gift } from "../../lib/models.js";
import { Button } from "../Button/Button.js";
import { GiftCard } from "../GiftCard/GiftCard.js";
import { ArrowRightIcon, MicIcon } from "../Icons.js";
import { LottieConfetti } from "../LottieConfetti/LottieConfetti.js";
import { ReplyPanel, type ReplyMode } from "../ReplyPanel/ReplyPanel.js";
import { Wordmark } from "../Wordmark/Wordmark.js";
import { MemoryTags } from "./MemoryTags.js";
import { CelebrationTemplate } from "./templates/CelebrationTemplate.js";
import { LoveLetterTemplate } from "./templates/LoveLetterTemplate.js";
import { LuxuryGiftTemplate } from "./templates/LuxuryGiftTemplate.js";
import { MemoryScrapbookTemplate } from "./templates/MemoryScrapbookTemplate.js";
import { MusicPlayerTemplate } from "./templates/MusicPlayerTemplate.js";

export interface ListenContentProps {
  gift: Gift;
  mix: GiftMixController;
  embedded: boolean;
  live: boolean;
  branded: boolean;
  occasionLabel: string;
  Heading: "h1" | "h2";
  recipientPin?: string;
  onMakeOne?: () => void;
}

/**
 * The opened-message experience: voice card + player, optional photo memory
 * gallery, reply actions (or inert preview placeholders) and the short
 * confetti ending after the voice finishes naturally.
 */
export function ListenContent({
  gift,
  mix,
  embedded,
  live,
  branded,
  occasionLabel,
  Heading,
  recipientPin,
  onMakeOne,
}: ListenContentProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [panelMode, setPanelMode] = useState<ReplyMode | null>(null);
  const [endingVisible, setEndingVisible] = useState(false);
  const [memoryShown, setMemoryShown] = useState(false);
  const wasEndedRef = useRef(false);
  const memoryImages = gift.images ?? [];
  const hasMemories = memoryImages.length > 0;

  // Attached photos fade in one by one starting 2 seconds after this opened
  // message view appears, then stay clearly visible.
  useEffect(() => {
    if (!hasMemories) {
      return;
    }
    const timer = window.setTimeout(() => setMemoryShown(true), 2000);
    return () => window.clearTimeout(timer);
  }, [hasMemories, gift.id]);

  // A short confetti ending (≈2 s) after the voice finishes naturally.
  // Replaying resets it; pausing never triggers it; reduced motion skips it.
  useEffect(() => {
    if (!mix.ended) {
      wasEndedRef.current = false;
      setEndingVisible(false);
      return;
    }
    if (wasEndedRef.current) {
      return;
    }
    wasEndedRef.current = true;
    if (reduceMotion) {
      return;
    }
    setEndingVisible(true);
    const timer = window.setTimeout(() => setEndingVisible(false), 2200);
    return () => window.clearTimeout(timer);
  }, [mix.ended, reduceMotion]);

  const closePanel = useCallback((): void => {
    setPanelMode(null);
    window.requestAnimationFrame(() => {
      document.getElementById("reply-voice-button")?.focus({ preventScroll: true });
    });
  }, []);

  const openPanel = (nextMode: ReplyMode): void => {
    setPanelMode(nextMode);
  };

  const memoryVisible = hasMemories && memoryShown;

  const header = (
    <div className="flex min-h-7 items-center">
      {branded ? (
        <Wordmark link={false} />
      ) : (
        <span className="font-mono text-[0.625rem] font-medium uppercase leading-tight tracking-[0.11em] text-accent">
          {occasionLabel} moment
        </span>
      )}
    </div>
  );

  const heading = (
    <Heading
      className={cx(
        "font-display font-bold text-ink [overflow-wrap:anywhere]",
        embedded
          ? "text-[1.45rem] leading-none tracking-[-0.035em] min-[900px]:text-[clamp(1.8rem,2.8vw,2.6rem)]"
          : "text-[clamp(1.7rem,7.9vw,2.25rem)] leading-none tracking-[-0.04em] min-[900px]:text-[clamp(2.2rem,3.6vw,3.8rem)] min-[900px]:leading-[0.96]",
      )}
    >
      From {gift.senderName}
    </Heading>
  );

  const giftCard = (
    <GiftCard
      compact={embedded}
      dedication={gift.dedication}
      playing={mix.playing}
      ended={mix.ended}
      currentTimeMs={mix.currentTimeMs}
      durationMs={mix.durationMs}
      levels={mix.levels}
      onToggle={() => void mix.toggle()}
      error={mix.error}
      revealDedication
    />
  );

  const replyContent = live ? (
    panelMode ? (
      <ReplyPanel
        giftId={gift.id}
        senderName={gift.senderName}
        plan={gift.plan}
        recipientPin={recipientPin}
        initialMode={panelMode}
        onClose={closePanel}
      />
    ) : (
      <div className="flex flex-col gap-2">
        <Button
          id="reply-voice-button"
          fullWidth
          leadingIcon={<MicIcon />}
          onClick={() => openPanel("VOICE")}
        >
          Reply with your voice
        </Button>
        <Button fullWidth variant="secondary" size="md" onClick={() => openPanel("TEXT")}>
          Write a note instead
        </Button>
        <Button fullWidth variant="secondary" size="md" onClick={() => openPanel("REACTION")}>
          React with emoji
        </Button>
      </div>
    )
  ) : (
    <div className="flex flex-col gap-2" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <span className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-transparent bg-accent-fill px-6 text-center text-[0.9375rem] font-semibold leading-none tracking-[-0.015em] text-on-accent [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0">
          <MicIcon aria-hidden="true" />
          Reply with your voice
        </span>
        <span className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-accent bg-surface px-5 text-center text-sm font-semibold leading-none tracking-[-0.015em] text-ink">
          Write a note instead
        </span>
        <span className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-accent bg-surface px-5 text-center text-sm font-semibold leading-none tracking-[-0.015em] text-ink">
          React with emoji
        </span>
      </div>
    </div>
  );

  const makeOneLink = (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-[0.8125rem] font-semibold text-ink no-underline transition-colors hover:bg-accent-soft hover:text-accent-strong [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-accent"
      onClick={onMakeOne}
    >
      Make one for someone
      <ArrowRightIcon aria-hidden="true" />
    </Link>
  );

  const contentClassName = cx(
    "mx-auto flex w-full flex-1 flex-col",
    embedded
      ? "max-w-none gap-2 px-3.5 py-3 md:gap-3 md:px-5 md:py-5"
      : "max-w-[480px] gap-3 px-4 pt-3 pb-4 md:max-w-none md:gap-4 md:px-10 md:pt-4 md:pb-5 lg:px-16",
  );

  const templateId = resolveGiftTemplate(gift.template);

  const templateProps = {
    gift,
    mix,
    embedded,
    live,
    branded,
    occasionLabel,
    Heading,
    memoryImages,
    memoryVisible,
    reduceMotion,
    header,
    replyContent,
    makeOneLink,
    panelOpen: Boolean(panelMode),
  };

  if (templateId !== "classic") {
    return (
      <>
        {endingVisible && !reduceMotion ? <LottieConfetti contained={embedded} /> : null}
        <div className="relative flex w-full flex-1 flex-col">
          {templateId === "love_letter" ? (
            <LoveLetterTemplate {...templateProps} />
          ) : templateId === "music_player" ? (
            <MusicPlayerTemplate {...templateProps} />
          ) : templateId === "memory_scrapbook" ? (
            <MemoryScrapbookTemplate {...templateProps} />
          ) : templateId === "luxury_gift" ? (
            <LuxuryGiftTemplate {...templateProps} />
          ) : (
            <CelebrationTemplate {...templateProps} />
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {endingVisible && !reduceMotion ? <LottieConfetti contained={embedded} /> : null}
      <div className="relative flex w-full flex-1 flex-col">
        <div className={contentClassName}>
          {header}

          {/* Voice left, replies right on large screens; photo tags hang
              directly off the bottom of the voice note so everything fits on
              one screen on mobile and desktop with no scrolling. */}
          <div className="flex flex-col gap-3 md:gap-4 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.12fr)_minmax(320px,0.88fr)] min-[900px]:items-start min-[900px]:gap-8">
            <div
              className={cx(
                "flex min-w-0 flex-col gap-3 md:gap-3.5",
                panelMode && "hidden min-[900px]:flex",
              )}
            >
              {heading}
              {giftCard}
              {hasMemories ? (
                <MemoryTags
                  images={memoryImages}
                  visible={memoryVisible}
                  reduceMotion={reduceMotion}
                />
              ) : null}
            </div>

            <aside
              className={cx(
                "flex flex-col gap-2.5 min-[900px]:self-start",
                embedded
                  ? "min-[900px]:pt-[clamp(28px,2.6vw,44px)]"
                  : "min-[900px]:pt-[clamp(44px,4.4vw,72px)]",
              )}
              aria-label="Reply to the sender"
            >
              {replyContent}
            </aside>
          </div>

          {live ? (
            <div
              className={cx(
                "mt-auto flex justify-center pt-1 min-[900px]:mt-0 min-[900px]:justify-start min-[900px]:pt-0",
                panelMode && "hidden min-[900px]:flex",
              )}
            >
              {makeOneLink}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
