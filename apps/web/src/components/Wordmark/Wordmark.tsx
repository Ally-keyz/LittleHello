import { Link } from "react-router";
import { cx } from "../../lib/cx.js";

export interface WordmarkProps {
  tone?: "ink" | "ivory";
  /** Render as a link to the landing page. Defaults to true. */
  link?: boolean;
  className?: string;
}

export function Wordmark({ tone = "ink", link = true, className }: WordmarkProps) {
  const classes = cx(
    "inline-flex w-fit items-center gap-1 font-display text-[1.3rem] font-bold leading-none tracking-[-0.05em] no-underline",
    tone === "ivory" ? "text-ink" : "text-ink",
    className,
  );
  const content = (
    <>
      LittleHello
      <span
        className="inline-block h-1.5 w-1.5 -translate-y-px rounded-full bg-accent-fill"
        aria-hidden="true"
      />
    </>
  );
  if (!link) {
    return <span className={classes}>{content}</span>;
  }
  return (
    <Link
      to="/"
      className={cx(classes, "-mx-1 min-h-11 rounded-xl px-1 py-2")}
      aria-label="LittleHello home"
    >
      {content}
    </Link>
  );
}
