import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { LIMITS, getMelodiesForOccasion, OCCASION_META } from "@littlehello/shared";
import { Button } from "../components/Button/Button.js";
import { FlowHeader } from "../components/FlowHeader/FlowHeader.js";
import {
  MicIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
} from "../components/Icons.js";
import { MelodyPicker } from "../components/MelodyPicker/MelodyPicker.js";
import { Recorder } from "../components/Recorder/Recorder.js";
import { ScreenLayout } from "../components/ScreenLayout/ScreenLayout.js";
import { VolumeSlider } from "../components/VolumeSlider/VolumeSlider.js";
import { Waveform } from "../components/Waveform/Waveform.js";
import { useDocumentMeta } from "../hooks/useDocumentMeta.js";
import { useGiftMix } from "../lib/audio/useGiftMix.js";
import { useMelodyAudition } from "../lib/audio/useMelodyAudition.js";
import { formatClock } from "../lib/format.js";
import {
  isExternalMelody,
  isNoMelody,
  NO_MELODY_OPTION,
  NO_MELODY_SLUG,
  resolveGiftMelody,
  searchPlaceholderMelodies,
  searchSongPreviews,
  type ExternalMelody,
  type MelodyOption,
} from "../lib/melodyCatalog.js";
import { occasionMoodStyle } from "../lib/occasionMood.js";
import { useDraft } from "../state/useDraft.js";

const NO_MELODY_PATTERN = /no melody|none|silent|voice only|no music/i;

export function RecordPage() {
  useDocumentMeta("Record your voice · LittleHello");
  const navigate = useNavigate();
  const { draft, updateDraft, setAudio } = useDraft();
  const occasionMelodies = useMemo(() => getMelodiesForOccasion(draft.occasion), [draft.occasion]);
  const audition = useMelodyAudition();
  const [query, setQuery] = useState("");
  const [songResults, setSongResults] = useState<ExternalMelody[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const recipient = draft.recipientName.trim() || "someone special";
  const hasAudio = draft.audio !== null;
  const trimmedQuery = query.trim();
  const noMelodySelected = draft.melodySlug === NO_MELODY_SLUG;

  useEffect(() => {
    if (trimmedQuery.length < 2) {
      setSongResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    setSearchError(null);
    const timer = window.setTimeout(() => {
      searchSongPreviews(trimmedQuery, controller.signal)
        .then((tracks) => {
          if (!controller.signal.aborted) {
            setSongResults(tracks);
          }
        })
        .catch(() => {
          if (controller.signal.aborted) {
            return;
          }
          setSongResults([]);
          setSearchError(
            "Song search is unavailable right now. Our placeholder tones still work.",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery]);

  const selectedExternal =
    draft.melodyExternal && draft.melodyExternal.slug === draft.melodySlug
      ? draft.melodyExternal
      : null;

  const suggestedOptions = useMemo<MelodyOption[]>(() => {
    if (!selectedExternal) {
      return [NO_MELODY_OPTION, ...occasionMelodies];
    }
    return [
      selectedExternal,
      NO_MELODY_OPTION,
      ...occasionMelodies.filter((melody) => melody.slug !== selectedExternal.slug),
    ];
  }, [occasionMelodies, selectedExternal]);

  const localMatches = useMemo(
    () => (trimmedQuery ? searchPlaceholderMelodies(trimmedQuery) : []),
    [trimmedQuery],
  );

  const visibleOptions = useMemo<MelodyOption[]>(() => {
    if (!trimmedQuery) {
      return suggestedOptions;
    }
    return [
      ...(NO_MELODY_PATTERN.test(trimmedQuery) ? [NO_MELODY_OPTION] : []),
      ...songResults,
      ...localMatches,
    ];
  }, [trimmedQuery, suggestedOptions, songResults, localMatches]);

  const melodySummary = searching
    ? "Searching…"
    : trimmedQuery
      ? `${visibleOptions.length} result${visibleOptions.length === 1 ? "" : "s"}`
      : `Suggested for ${OCCASION_META[draft.occasion].label}`;

  const resolvedMelody = useMemo(
    () =>
      resolveGiftMelody({
        melodySlug: draft.melodySlug,
        melodyExternal: draft.melodyExternal,
      }),
    [draft.melodySlug, draft.melodyExternal],
  );

  // Preview of the sender's own recording with the chosen background melody.
  const recordMix = useGiftMix({
    melody: resolvedMelody.melody,
    melodyAudioUrl: resolvedMelody.audioUrl,
    musicEnabled: resolvedMelody.musicEnabled,
    voice: draft.audio
      ? { kind: "blob", blob: draft.audio.blob }
      : { kind: "placeholder", durationSec: 11 },
    voiceVolume: draft.voiceVolume,
    musicVolume: draft.musicVolume,
    durationHintMs: draft.audio?.durationMs,
  });

  const recordPlaying = recordMix.playing;
  const recordEnded = recordMix.ended;
  const recordDurationMs = recordMix.durationMs || draft.audio?.durationMs || 0;
  const recordButtonLabel = recordPlaying ? "Pause" : recordEnded ? "Replay" : "Play";
  const recordButtonAria = recordPlaying
    ? "Pause your record"
    : recordEnded
      ? "Replay your record"
      : "Listen to your record";

  const handleSelect = (option: MelodyOption): void => {
    // Selecting a melody stops any preview that is currently playing.
    audition.stop();
    if (isNoMelody(option)) {
      updateDraft({ melodySlug: NO_MELODY_SLUG, melodyExternal: null });
      return;
    }
    if (isExternalMelody(option)) {
      updateDraft({ melodySlug: option.slug, melodyExternal: option });
      return;
    }
    updateDraft({ melodySlug: option.slug, melodyExternal: null });
  };

  const handleTogglePlay = (option: MelodyOption): void => {
    if (isNoMelody(option)) {
      return;
    }
    if (audition.playingSlug === option.slug) {
      audition.stop();
      return;
    }
    audition.play(option);
  };

  const handleListenRecord = (): void => {
    audition.stop();
    void recordMix.toggle();
  };

  return (
    <ScreenLayout
      id="main-content"
      theme={draft.occasion}
      style={occasionMoodStyle(draft.occasion, { glow: true })}
      header={<FlowHeader backTo="/create/dedication" backLabel="Names" step={3} />}
      footer={
        <>
          {!hasAudio ? (
            <p className="text-center text-[0.7rem] leading-snug text-ink-muted md:mr-auto md:text-left">
              Record or upload your voice to preview your gift.
            </p>
          ) : null}
          <Button
            fullWidth
            disabled={!hasAudio}
            onClick={() => navigate("/create/preview")}
          >
            Preview gift
          </Button>
        </>
      }
    >
      <div className="flex w-full flex-col gap-2.5 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start lg:gap-x-8 lg:gap-y-4">
        <div className="flex max-w-[680px] flex-col gap-1.5 lg:col-span-2">
          <h1 className="text-[clamp(1.65rem,7vw,2rem)] font-bold tracking-[-0.04em] text-ink md:text-[clamp(2.2rem,3.6vw,3rem)]">
            Say it in your voice
          </h1>
          <p className="text-[0.8125rem] leading-snug text-ink-muted md:text-sm">
            For {recipient} · up to {LIMITS.recordingSecondsMax} seconds
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-[2px] lg:col-start-1 lg:row-start-2">
          <Recorder
            className="min-w-0 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-5"
            maxSeconds={LIMITS.recordingSecondsMax}
            allowUpload
            initialAsset={draft.audio}
            onAssetChange={setAudio}
          />

          <section
            className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-2.5"
            aria-labelledby="mix-heading"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2
                id="mix-heading"
                className="font-display text-[1.05rem] font-semibold leading-tight tracking-[-0.025em] text-ink"
              >
                Balance the mix
              </h2>
              {noMelodySelected ? (
                <span className="font-mono text-[0.5rem] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  No melody
                </span>
              ) : null}
            </div>

            {draft.audio ? (
              <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-raised p-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  leadingIcon={
                    recordPlaying ? <PauseIcon /> : recordEnded ? <ReplayIcon /> : <PlayIcon />
                  }
                  onClick={handleListenRecord}
                  aria-label={recordButtonAria}
                  className="shrink-0"
                >
                  {recordButtonLabel}
                </Button>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[0.72rem] font-semibold leading-tight text-ink">
                      Listen to your record
                    </span>
                    <span className="shrink-0 font-mono text-[0.5rem] font-medium tabular-nums text-ink-muted">
                      {formatClock(recordMix.currentTimeMs)} / {formatClock(recordDurationMs)}
                    </span>
                  </div>
                  <Waveform
                    levels={recordMix.levels}
                    active={recordPlaying}
                    bars={24}
                    seed={9}
                    dense
                  />
                </div>
              </div>
            ) : null}

            {recordMix.error ? (
              <p
                className="rounded-xl bg-danger-soft px-3 py-2 text-[0.72rem] font-medium leading-snug text-danger"
                role="alert"
              >
                {recordMix.error}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5">
              <VolumeSlider
                label="Voice"
                icon={<MicIcon aria-hidden="true" />}
                value={draft.voiceVolume}
                onChange={(voiceVolume) => updateDraft({ voiceVolume })}
              />
              <VolumeSlider
                label="Music"
                icon={<MusicIcon aria-hidden="true" />}
                value={draft.musicVolume}
                onChange={(musicVolume) => updateDraft({ musicVolume })}
                disabled={noMelodySelected}
              />
            </div>
          </section>
        </div>

        <section
          className="flex h-[204px] min-w-0 flex-col gap-2 min-[390px]:h-[230px] lg:col-start-2 lg:row-start-2 lg:h-[340px] lg:gap-3 lg:self-start lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-5"
          aria-labelledby="melody-heading"
        >
          <div className="flex flex-none items-baseline justify-between gap-2">
            <h2
              id="melody-heading"
              className="font-display text-[1.05rem] font-semibold leading-tight tracking-[-0.025em] text-ink md:text-[1.15rem]"
            >
              Add a melody
            </h2>
            <span className="truncate text-right font-mono text-[0.5625rem] font-medium leading-snug tracking-[0.01em] text-ink-muted">
              {melodySummary}
            </span>
          </div>

          <div className="flex flex-none flex-col">
            <label className="sr-only" htmlFor="melody-search">
              Search songs
            </label>
            <input
              id="melody-search"
              className="h-11 w-full rounded-xl border-[1.5px] border-border-strong bg-surface px-3.5 text-sm text-ink transition-colors placeholder:text-ink-muted/75 hover:border-accent focus:border-accent"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search any song (30s previews)…"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <div className="relative min-h-0 flex-1 overflow-y-auto pr-0.5">
            {searchError ? (
              <p
                className="mb-1.5 rounded-xl bg-danger-soft px-3 py-2 text-[0.72rem] font-medium leading-snug text-danger"
                role="alert"
              >
                {searchError}
              </p>
            ) : null}

            {audition.error ? (
              <p
                className="mb-1.5 rounded-xl bg-danger-soft px-3 py-2 text-[0.72rem] font-medium leading-snug text-danger"
                role="alert"
              >
                {audition.error}
              </p>
            ) : null}

            <MelodyPicker
              options={visibleOptions}
              value={draft.melodySlug}
              onSelect={handleSelect}
              onTogglePlay={handleTogglePlay}
              playingSlug={audition.playingSlug}
              labelledBy="melody-heading"
              emptyMessage={
                searching
                  ? "Searching songs…"
                  : trimmedQuery
                    ? `No songs found for “${trimmedQuery}”.`
                    : "No melodies yet."
              }
            />
          </div>
        </section>
      </div>
    </ScreenLayout>
  );
}
