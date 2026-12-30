import { useEffect, useMemo, useRef, useState } from "react";
import { LottieLight } from "lottie-react";
import { motion, useReducedMotion } from "motion/react";
import giftBoxAnimation from "../../assets/lottie/gift-box.json";
import { Wordmark } from "../Wordmark/Wordmark.js";

const GIFT_BOX_DATA: object = giftBoxAnimation as object;

export interface GroupJoinIntroProps {
  onComplete: () => void;
  durationMs?: number;
}

interface Member {
  label: string;
  initial: string;
  fromAngle: number;
  fromDist: number;
  delay: number;
}

const MEMBERS: Member[] = [
  { label: "Maya", initial: "M", fromAngle: 205, fromDist: 270, delay: 0.15 },
  { label: "Tariq", initial: "T", fromAngle: 335, fromDist: 270, delay: 0.55 },
  { label: "Lina", initial: "L", fromAngle: 160, fromDist: 250, delay: 0.95 },
  { label: "Jo", initial: "J", fromAngle: 20, fromDist: 250, delay: 1.35 },
  { label: "Sam", initial: "S", fromAngle: 235, fromDist: 300, delay: 1.75 },
  { label: "You", initial: "+", fromAngle: 305, fromDist: 300, delay: 2.15 },
];

// Timeline (seconds). Total ~5s.
const T = {
  memberFly: 0.85,
  voicePulse: 0.65,
  giftOpenAt: 3.05,      // lid opens, voices collected
  giftSendAt: 3.55,      // gift flies toward envelope
  envelopeReceiveAt: 3.85,
  envelopeCloseAt: 4.15,
  sealStampAt: 4.35,
};

const HUB_R = 70;
const VOICE_DELAY = 0.12;

function polar(angleDeg: number, dist: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(rad) * dist, y: Math.sin(rad) * dist };
}

export function GroupJoinIntro({ onComplete, durationMs = 5000 }: GroupJoinIntroProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const effectiveDuration = reduceMotion ? 900 : durationMs;

  const [clock, setClock] = useState(0);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    let raf = 0;
    const finish = window.setTimeout(onComplete, effectiveDuration);
    if (reduceMotion) return () => window.clearTimeout(finish);
    const tick = (now: number) => {
      if (startRef.current == null) startRef.current = now;
      const elapsed = now - startRef.current;
      setClock(Math.min(elapsed, effectiveDuration));
      if (elapsed < effectiveDuration) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(finish);
      cancelAnimationFrame(raf);
    };
  }, [effectiveDuration, onComplete, reduceMotion]);

  const tSec = clock / 1000;

  const joinedCount = useMemo(() => {
    if (reduceMotion) return MEMBERS.length;
    return MEMBERS.filter((m) => tSec >= m.delay + T.memberFly).length;
  }, [tSec, reduceMotion]);

  const lidOpen = reduceMotion || tSec >= T.giftOpenAt;
  const giftFlying = !reduceMotion && tSec >= T.giftSendAt && tSec < T.envelopeReceiveAt;
  const showEnvelope = reduceMotion || tSec >= T.giftSendAt;
  const envelopeClosed = reduceMotion || tSec >= T.envelopeCloseAt;
  const sealed = reduceMotion || tSec >= T.sealStampAt;

  const phaseText = sealed
    ? "Sealed and ready — opening your form…"
    : envelopeClosed
      ? "Envelope sealed. Sending…"
      : showEnvelope
        ? "Gift is on its way to the envelope…"
        : lidOpen
          ? "Gift collected every voice!"
          : joinedCount === 0
            ? "Calling your circle together…"
            : `${joinedCount} of ${MEMBERS.length} voices joining…`;

  // gift travel progress (0..1) between send and receive
  const giftTravel = reduceMotion
    ? 1
    : Math.min(1, Math.max(0, (tSec - T.giftSendAt) / (T.envelopeReceiveAt - T.giftSendAt)));

  return (
    <motion.div
      key="group-join-intro"
      className="fixed inset-0 z-50 flex min-h-dvh flex-col items-center justify-between overflow-hidden bg-bg px-6 py-7 text-ink"
      style={{
        backgroundImage:
          "radial-gradient(720px 480px at 50% 46%, rgba(242,90,28,0.22) 0%, rgba(242,90,28,0.06) 50%, transparent 74%)",
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.98 }}
      transition={{ duration: reduceMotion ? 0.18 : 0.42, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
      aria-label="Preparing Group Voice Surprise"
    >
      <div className="flex w-full max-w-[960px] items-center justify-between">
        <Wordmark link={false} />
      </div>

      {/* Bigger center stage */}
      <div className="relative flex flex-1 flex-col items-center justify-center gap-8">
        <div className="relative flex h-[380px] w-[420px] items-center justify-center sm:h-[420px] sm:w-[480px]">
          {/* Ambient rings */}
          <svg
            viewBox="-240 -210 480 420"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f25a1c" stopOpacity="0.28" />
                <stop offset="60%" stopColor="#f25a1c" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#f25a1c" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="0" cy="0" r="140" fill="url(#hubGlow)" />
            <motion.circle
              cx="0" cy="0" r="104"
              fill="none" stroke="#f25a1c" strokeOpacity="0.22"
              strokeWidth="1.5" strokeDasharray="6 6"
              initial={false}
              animate={{ rotate: reduceMotion ? 0 : 360 }}
              style={{ transformOrigin: "0px 0px" }}
              transition={{ rotate: { duration: 28, repeat: Infinity, ease: "linear" } }}
            />
            <motion.circle
              cx="0" cy="0" r="156"
              fill="none" stroke="#f25a1c" strokeOpacity="0.14"
              strokeWidth="1.2" strokeDasharray="4 10"
              initial={false}
              animate={{ rotate: reduceMotion ? 0 : -360 }}
              style={{ transformOrigin: "0px 0px" }}
              transition={{ rotate: { duration: 40, repeat: Infinity, ease: "linear" } }}
            />

            {/* Connector arcs + travelling voice pulses */}
            {MEMBERS.map((m) => {
              const arrive = polar(m.fromAngle, HUB_R + 52);
              const pulseAt = m.delay + T.memberFly + VOICE_DELAY;
              const p = reduceMotion
                ? 1
                : Math.min(1, Math.max(0, (tSec - pulseAt) / T.voicePulse));
              const dx = arrive.x;
              const dy = arrive.y;
              const cx = (dx + 0) / 2 - dy * 0.18;
              const cy = (dy + 0) / 2 + dx * 0.18;
              return (
                <g key={m.label}>
                  <motion.path
                    d={`M ${dx} ${dy} Q ${cx} ${cy} 0 0`}
                    fill="none"
                    stroke="#f25a1c"
                    strokeOpacity="0.3"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    initial={false}
                    animate={{ pathLength: p, opacity: p > 0 ? 0.65 : 0 }}
                    transition={{ duration: 0.2 }}
                  />
                </g>
              );
            })}
          </svg>

          {/* Central hub: gift box → envelope */}
          <motion.div
            className="relative z-10 flex h-[136px] w-[136px] items-center justify-center"
            animate={{
              scale: lidOpen && !showEnvelope ? [1, 1.12, 1] : 1,
            }}
            transition={{ duration: 0.5, ease: "easeInOut" }}
          >
            {!showEnvelope ? (
              <GiftBox
                open={lidOpen}
                collected={joinedCount}
                total={MEMBERS.length}
                reduceMotion={reduceMotion}
              />
            ) : (
              <Envelope
                closed={envelopeClosed}
                sealed={sealed}
                reduceMotion={reduceMotion}
              />
            )}
          </motion.div>

          {/* Gift flying from box to envelope during transition */}
          {giftFlying && (
            <motion.div
              className="pointer-events-none absolute z-20"
              animate={{
                x: [0, 0],
                y: [0, 46],
                scale: [1, 0.55],
                opacity: [1, 0.9],
              }}
              transition={{ duration: T.envelopeReceiveAt - T.giftSendAt, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-accent-fill bg-surface shadow-[0_10px_28px_rgba(242,90,28,0.35)]">
                <span className="text-xl">🎁</span>
              </div>
            </motion.div>
          )}

          {/* Send sparkles around envelope when it receives */}
          {showEnvelope && !sealed && !reduceMotion && (
            <>
              {Array.from({ length: 8 }).map((_, i) => {
                const a = (i / 8) * Math.PI * 2;
                const r = 96;
                return (
                  <motion.span
                    key={i}
                    className="pointer-events-none absolute z-20 h-1.5 w-1.5 rounded-full bg-accent-fill"
                    initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                    animate={{
                      x: Math.cos(a) * r,
                      y: Math.sin(a) * r,
                      opacity: [0, 1, 0],
                      scale: [0.4, 1.1, 0.4],
                    }}
                    transition={{ duration: 0.7, ease: "easeOut", delay: i * 0.03 }}
                  />
                );
              })}
            </>
          )}

          {/* Members + voice pulses */}
          {MEMBERS.map((m) => {
            const start = polar(m.fromAngle, m.fromDist);
            const arrive = polar(m.fromAngle, HUB_R + 52);
            const arriveAt = m.delay + T.memberFly;
            const flyVisible = reduceMotion || tSec >= m.delay;
            const pillOpacity = reduceMotion ? 1 : flyVisible ? 1 : 0;

            const pulseAt = arriveAt + VOICE_DELAY;
            const pulseProgress = reduceMotion
              ? 1
              : Math.min(1, Math.max(0, (tSec - pulseAt) / T.voicePulse));
            const pulseOpacity =
              reduceMotion ? 0 : pulseProgress > 0 && pulseProgress < 1 ? 1 : 0;

            const isYou = m.label === "You";

            return (
              <div key={m.label} aria-hidden="true">
                <motion.div
                  className="absolute left-1/2 top-1/2 z-30 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-1 pr-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.08)]"
                  initial={false}
                  animate={{
                    x: reduceMotion ? arrive.x : flyVisible ? arrive.x : start.x,
                    y: reduceMotion ? arrive.y : flyVisible ? arrive.y : start.y,
                    opacity: pillOpacity,
                    scale: flyVisible ? 1 : 0.5,
                  }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : {
                          x: { delay: m.delay, type: "spring", stiffness: 185, damping: 18 },
                          y: { delay: m.delay, type: "spring", stiffness: 185, damping: 18 },
                          opacity: { delay: m.delay, duration: 0.2 },
                          scale: { delay: m.delay, duration: 0.35 },
                        }
                  }
                >
                  <span
                    className={
                      isYou
                        ? "flex h-7 w-7 items-center justify-center rounded-full bg-accent-fill font-display text-xs font-bold text-on-accent"
                        : "flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft font-display text-xs font-bold text-accent"
                    }
                  >
                    {m.initial}
                  </span>
                  <span className="font-display text-xs font-semibold text-ink">
                    {m.label}
                  </span>
                </motion.div>

                {!reduceMotion && (
                  <motion.div
                    className="absolute left-1/2 top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-fill shadow-[0_0_14px_rgba(242,90,28,0.85)]"
                    animate={{
                      x: arrive.x * (1 - pulseProgress),
                      y: arrive.y * (1 - pulseProgress),
                      opacity: pulseOpacity,
                      scale: pulseOpacity ? [0.6, 1.3, 0.7] : 0.6,
                    }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Copy */}
        <div className="flex max-w-[460px] flex-col items-center gap-2 text-center">
          <p className="inline-flex items-center gap-2 font-mono text-[0.625rem] font-medium uppercase tracking-[0.12em] text-accent">
            Group Voice Surprise
          </p>
          <h1 className="text-[clamp(1.7rem,6vw,2.5rem)] font-bold leading-[1.04] tracking-[-0.04em] text-ink">
            Voices coming together.
          </h1>
          <p className="text-sm text-ink-muted">{phaseText}</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="flex w-full max-w-[320px] flex-col items-center gap-2 pb-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
          <div
            className="h-full origin-left rounded-full bg-accent-fill"
            style={{ transform: `scaleX(${Math.min(1, tSec / (effectiveDuration / 1000))})` }}
          />
        </div>
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- */
/* Gift box with animated lid + voice counter                       */
/* ---------------------------------------------------------------- */
function GiftBox({
  open,
  collected,
  total,
  reduceMotion,
}: {
  open: boolean;
  collected: number;
  total: number;
  reduceMotion: boolean;
}) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center">
      {/* Lottie gift box */}
      <div
        className="h-[96px] w-[96px]"
        aria-hidden="true"
        data-lottie="group-gift-box"
      >
        <LottieLight
          src={GIFT_BOX_DATA}
          autoplay={!reduceMotion}
          loop={!reduceMotion}
          className="h-full w-full"
        />
      </div>

      {/* Animated lid (purely decorative, opens when voices collected) */}
      <motion.div
        className="pointer-events-none absolute left-1/2 top-[26px] h-3 w-[86px] -translate-x-1/2 rounded-md bg-accent-fill shadow-[0_4px_10px_rgba(242,90,28,0.35)]"
        initial={false}
        animate={{
          y: open ? -18 : 0,
          rotate: open && !reduceMotion ? -8 : 0,
          opacity: open ? 0.95 : 0,
        }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Counter pill */}
      <span className="-mt-1.5 rounded-full bg-accent-fill/10 px-2 py-0.5 font-mono text-[0.58rem] font-semibold uppercase tracking-[0.1em] text-accent">
        {collected}/{total} in
      </span>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Media-style envelope with flap + seal                            */
/* ---------------------------------------------------------------- */
function Envelope({
  closed,
  sealed,
  reduceMotion,
}: {
  closed: boolean;
  sealed: boolean;
  reduceMotion: boolean;
}) {
  return (
    <motion.div
      className="relative flex h-[112px] w-[136px] items-center justify-center"
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <svg viewBox="0 0 136 112" className="h-full w-full" aria-hidden="true">
        {/* Back panel */}
        <rect
          x="8" y="24" width="120" height="76" rx="10"
          fill="var(--color-surface, #fff)"
          stroke="#f25a1c" strokeWidth="2.5"
        />
        {/* Inner shadow */}
        <rect
          x="14" y="30" width="108" height="64" rx="6"
          fill="rgba(242,90,28,0.06)"
        />

        {/* Bottom fold lines */}
        <path
          d="M10 100 L68 68 L126 100"
          fill="none" stroke="#f25a1c" strokeWidth="2" strokeOpacity="0.5"
          strokeLinecap="round"
        />

        {/* Side flaps */}
        <path
          d="M8 30 L68 68 L8 96"
          fill="none" stroke="#f25a1c" strokeWidth="2" strokeOpacity="0.45"
          strokeLinecap="round"
        />
        <path
          d="M128 30 L68 68 L128 96"
          fill="none" stroke="#f25a1c" strokeWidth="2" strokeOpacity="0.45"
          strokeLinecap="round"
        />

        {/* Top flap — animates closed */}
        <motion.path
          d="M8 30 L68 68 L128 30 Z"
          fill="var(--color-surface, #fff)"
          stroke="#f25a1c"
          strokeWidth="2.5"
          strokeLinejoin="round"
          initial={false}
          animate={{
            opacity: closed ? 1 : 0.85,
            scaleY: closed ? 1 : 0.85,
          }}
          style={{ transformOrigin: "68px 30px" }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Seal */}
        {sealed && (
          <motion.g
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 18 }}
            style={{ transformOrigin: "68px 68px" }}
          >
            <circle cx="68" cy="68" r="12" fill="#f25a1c" />
            <circle cx="68" cy="68" r="8" fill="none" stroke="#fff" strokeWidth="1.5" strokeOpacity="0.85" />
            <path
              d="M62 68 L66.5 72.5 L74 64.5"
              fill="none" stroke="#fff" strokeWidth="2.2"
              strokeLinecap="round" strokeLinejoin="round"
            />
          </motion.g>
        )}
      </svg>

      {/* Send motion lines when envelope is about to be sent */}
      {closed && !reduceMotion && (
        <>
          <motion.span
            className="pointer-events-none absolute -left-6 top-1/2 h-0.5 w-8 -translate-y-1/2 rounded-full bg-accent-fill/60"
            animate={{ x: [0, -10, 0], opacity: [0.2, 0.7, 0.2] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            className="pointer-events-none absolute -right-6 top-1/2 h-0.5 w-8 -translate-y-1/2 rounded-full bg-accent-fill/60"
            animate={{ x: [0, 10, 0], opacity: [0.2, 0.7, 0.2] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
          />
        </>
      )}
    </motion.div>
  );
}