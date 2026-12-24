import { useId } from "react";
import { cx } from "../../lib/cx.js";
import {
  isExternalMelody,
  isNoMelody,
  melodySubtitle,
  type MelodyOption,
} from "../../lib/melodyCatalog.js";
import { CheckIcon, PauseIcon, PlayIcon } from "../Icons.js";

export interface MelodyPickerProps {
  options: readonly MelodyOption[];
  /** Selected melody slug. */
  value: string;
  onSelect: (option: MelodyOption) => void;
  /** Starts/stops listening; never changes the selection. */
  onTogglePlay: (option: MelodyOption) => void;
  playingSlug?: string | null;
  labelledBy?: string;
  emptyMessage?: string;
}

/**
 * Searchable radio group. Every row has a dedicated play/pause button so
 * people can listen before selecting; clicking the label only selects.
 */
export function MelodyPicker({
  options,
  value,
  onSelect,
  onTogglePlay,
  playingSlug = null,
  labelledBy,
  emptyMessage = "No melodies found.",
}: MelodyPickerProps) {
  const groupName = useId();

  if (options.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border-strong bg-surface-raised px-3 py-3 text-[0.75rem] leading-snug text-ink-muted">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1.5" role="radiogroup" aria-labelledby={labelledBy}>
      {options.map((option) => {
        const selected = option.slug === value;
        const playing = playingSlug === option.slug;
        const external = isExternalMelody(option);
        const noMelody = isNoMelody(option);
        return (
          <div
            key={option.slug}
            className={cx(
              "flex min-h-11 min-w-0 items-center gap-1 rounded-xl border-[1.5px] border-border bg-surface pr-1 transition-[background-color,border-color] hover:border-accent has-[input:focus-visible]:outline has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus-ring",
              selected && "border-accent-fill bg-accent-soft",
            )}
          >
            <label className="relative flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 pl-2.5">
              <input
                className="sr-only"
                type="radio"
                name={groupName}
                value={option.slug}
                checked={selected}
                onChange={() => onSelect(option)}
              />
              <span
                className={cx(
                  "inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface text-on-accent [&_svg]:h-2.5 [&_svg]:w-2.5",
                  selected && "border-accent-fill bg-accent-fill text-on-accent",
                )}
                aria-hidden="true"
              >
                {selected ? <CheckIcon /> : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[0.78rem] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {option.title}
                </span>
                <span
                  className={cx(
                    "truncate font-mono text-[0.5625rem] font-medium leading-[1.35] text-ink-muted",
                    selected && "text-accent-strong",
                  )}
                >
                  {external && <span className="text-accent">♪ </span>}
                  {melodySubtitle(option)}
                </span>
              </span>
            </label>
            {!noMelody ? (
              <button
                type="button"
                className={cx(
                  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-transparent bg-transparent text-ink-muted transition-colors hover:border-accent hover:bg-surface hover:text-accent focus-visible:outline-[3px] focus-visible:outline-offset-2",
                  (playing || selected) && "text-accent",
                )}
                aria-label={playing ? `Pause ${option.title}` : `Play ${option.title}`}
                title={playing ? `Pause ${option.title}` : `Play ${option.title}`}
                aria-pressed={playing}
                onClick={() => onTogglePlay(option)}
              >
                {playing ? (
                  <PauseIcon aria-hidden="true" />
                ) : (
                  <PlayIcon aria-hidden="true" />
                )}
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
