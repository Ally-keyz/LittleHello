import type { CSSProperties, ReactNode } from "react";
import type { Occasion } from "@littlehello/shared";
import { cx } from "../../lib/cx.js";

export interface ScreenLayoutProps {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  theme?: Occasion | "default";
  tone?: "ivory" | "plum";
  embedded?: boolean;
  className?: string;
  contentClassName?: string;
  style?: CSSProperties;
  id?: string;
}

/**
 * Full-viewport, mobile-first shell. On phones it is a compact centred column
 * that fits the screen; from md up it expands to the full page width with
 * tighter top padding so each step fits without scrolling.
 */
export function ScreenLayout({
  children,
  header,
  footer,
  theme = "default",
  tone = "ivory",
  embedded = false,
  className,
  contentClassName,
  style,
  id,
}: ScreenLayoutProps) {
  return (
    <div
      className={cx(
        "relative min-h-dvh w-full overflow-x-clip bg-bg text-ink",
        tone === "plum" && "bg-surface-raised",
        className,
      )}
      style={style}
      data-theme={theme === "default" ? undefined : theme}
    >
      <main
        className={cx(
          "mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-2 px-4 pb-4 pt-2.5 md:max-w-none md:gap-3 md:px-10 md:pb-6 md:pt-4 lg:px-16",
          embedded && "min-h-0 gap-3 p-4 md:p-5",
        )}
        id={id}
        tabIndex={embedded ? undefined : -1}
      >
        {header ? <div className="flex flex-none flex-col gap-1.5">{header}</div> : null}
        <div className={cx("flex min-w-0 flex-1 flex-col gap-2.5 md:gap-3.5", contentClassName)}>
          {children}
        </div>
        {footer ? (
          <div className="mt-auto flex flex-none flex-col gap-2 pr-16 pt-1 md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-3 md:pr-24 md:pt-1.5 md:[&>a]:w-auto md:[&>a]:min-w-[200px] md:[&>a]:px-8 md:[&>button]:w-auto md:[&>button]:min-w-[200px] md:[&>button]:px-8">
            {footer}
          </div>
        ) : null}
      </main>
    </div>
  );
}
