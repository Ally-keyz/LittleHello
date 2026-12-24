import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { cx } from "../../lib/cx.js";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "ivory"
  | "ivoryOutline"
  | "danger"
  | "dangerSolid";
export type ButtonSize = "lg" | "md" | "sm";

interface ButtonBaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children: ReactNode;
}

type ButtonAsButton = ButtonBaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    to?: undefined;
    href?: undefined;
  };

type ButtonAsRouterLink = ButtonBaseProps &
  Omit<LinkProps, "className" | "children" | "to"> & {
    to: string;
    href?: undefined;
  };

type ButtonAsAnchor = ButtonBaseProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href"> & {
    href: string;
    to?: undefined;
  };

export type ButtonProps = ButtonAsButton | ButtonAsRouterLink | ButtonAsAnchor;

const BASE =
  "inline-flex w-auto items-center justify-center gap-2 rounded-xl border-[1.5px] font-body font-semibold leading-none tracking-[-0.015em] text-center no-underline whitespace-nowrap select-none transition-[transform,background-color,border-color,color] duration-150 active:translate-y-px active:scale-[0.996] disabled:pointer-events-none disabled:opacity-45";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border-accent-fill bg-accent-fill text-on-accent hover:border-accent-fill-hover hover:bg-accent-fill-hover",
  secondary:
    "border-accent bg-surface text-ink hover:border-accent-strong hover:bg-accent-soft",
  ghost: "border-transparent bg-transparent text-ink hover:bg-accent-soft hover:text-accent-strong",
  ivory: "border-ink bg-ink text-white hover:bg-[#1a1614]",
  ivoryOutline: "border-ink bg-transparent text-ink hover:border-accent hover:bg-accent-soft",
  danger: "border-danger bg-transparent text-danger hover:bg-danger-soft",
  dangerSolid:
    "border-danger bg-danger text-white hover:border-[#961d14] hover:bg-[#961d14]",
};

const SIZES: Record<ButtonSize, string> = {
  lg: "min-h-12 px-6 text-[0.9375rem]",
  md: "min-h-11 px-5 text-sm",
  sm: "min-h-11 px-4 text-[0.8125rem]",
};

const ICON = "inline-flex shrink-0 items-center justify-center [&>svg]:h-[18px] [&>svg]:w-[18px]";

export function Button(props: ButtonProps) {
  const {
    variant = "primary",
    size = "lg",
    fullWidth = false,
    className,
    leadingIcon,
    trailingIcon,
    children,
    ...rest
  } = props;

  const classes = cx(BASE, VARIANTS[variant], SIZES[size], fullWidth && "w-full", className);

  const content = (
    <>
      {leadingIcon ? (
        <span className={ICON} aria-hidden="true">
          {leadingIcon}
        </span>
      ) : null}
      <span className="inline-block">{children}</span>
      {trailingIcon ? (
        <span className={ICON} aria-hidden="true">
          {trailingIcon}
        </span>
      ) : null}
    </>
  );

  if (rest.to !== undefined) {
    const { to, ...linkRest } = rest;
    return (
      <Link to={to} className={classes} {...linkRest}>
        {content}
      </Link>
    );
  }

  if (rest.href !== undefined) {
    const { href, ...anchorRest } = rest;
    return (
      <a href={href} className={classes} {...anchorRest}>
        {content}
      </a>
    );
  }

  const { type = "button", ...buttonRest } = rest;
  return (
    <button type={type} className={classes} {...buttonRest}>
      {content}
    </button>
  );
}
