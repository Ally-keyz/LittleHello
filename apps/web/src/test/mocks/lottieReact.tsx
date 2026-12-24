import type { CSSProperties, HTMLAttributes, Ref } from "react";

interface MockLottieProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  as?: "div" | "span";
  src?: unknown;
  autoplay?: boolean;
  loop?: boolean | number;
  speed?: number;
  segment?: readonly [number, number];
  direction?: "forward" | "reverse";
  rendererSettings?: unknown;
  assetsPath?: string;
  debug?: boolean;
  subscriptions?: Record<string, unknown>;
  lottieRef?: Ref<unknown>;
}

/**
 * Unit tests run in jsdom, where lottie-web's module initialisation touches a
 * canvas that does not exist. Vitest aliases "lottie-react" to this lightweight
 * stand-in; real Lottie rendering is exercised by the Playwright suite.
 */
export function LottieLight(props: MockLottieProps) {
  const {
    as: Tag = "div",
    src: _src,
    autoplay: _autoplay,
    loop: _loop,
    speed: _speed,
    segment: _segment,
    direction: _direction,
    rendererSettings: _rendererSettings,
    assetsPath: _assetsPath,
    debug: _debug,
    subscriptions: _subscriptions,
    lottieRef: _lottieRef,
    style,
    ...rest
  } = props;

  return (
    <Tag
      {...rest}
      style={style as CSSProperties}
      data-lottie-mock="true"
    />
  );
}

export const Lottie = LottieLight;
export const LottieSvg = LottieLight;
