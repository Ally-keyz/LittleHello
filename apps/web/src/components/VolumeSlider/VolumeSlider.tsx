import { useId, type CSSProperties, type ReactNode } from "react";
import { cx } from "../../lib/cx.js";

export interface VolumeSliderProps {
  label: string;
  /** 0..1 */
  value: number;
  onChange: (value: number) => void;
  icon?: ReactNode;
  className?: string;
  disabled?: boolean;
}

export function VolumeSlider({
  label,
  value,
  onChange,
  icon,
  className,
  disabled = false,
}: VolumeSliderProps) {
  const id = useId();
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", disabled && "opacity-45", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label
          className="inline-flex items-center gap-1.5 text-[0.75rem] font-semibold leading-tight text-ink [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-accent"
          htmlFor={id}
        >
          {icon}
          {label}
        </label>
        <span className="font-mono text-[0.625rem] font-medium tabular-nums text-ink-muted" aria-hidden="true">
          {percent}%
        </span>
      </div>
      <input
        id={id}
        className="h-11 w-full cursor-pointer appearance-none touch-pan-y bg-transparent [&::-moz-range-progress]:h-1.5 [&::-moz-range-progress]:rounded-xl [&::-moz-range-progress]:bg-accent-fill [&::-moz-range-thumb]:h-[18px] [&::-moz-range-thumb]:w-[18px] [&::-moz-range-thumb]:rounded-xl [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-surface [&::-moz-range-thumb]:bg-accent-fill [&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-xl [&::-moz-range-track]:bg-border [&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-xl [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--color-accent-fill)_0%,var(--color-accent-fill)_var(--fill),var(--color-border)_var(--fill),var(--color-border)_100%)] [&::-webkit-slider-thumb]:mt-[-7px] [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-xl [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-surface [&::-webkit-slider-thumb]:bg-accent-fill"
        type="range"
        min={0}
        max={100}
        step={1}
        value={percent}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.currentTarget.value) / 100)}
        style={{ "--fill": `${percent}%` } as CSSProperties}
        aria-valuetext={`${percent} percent`}
      />
    </div>
  );
}
