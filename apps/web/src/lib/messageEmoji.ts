export interface SplitMessage {
  /** The message without its trailing attached emoji. */
  text: string;
  /** Trailing emojis split into grapheme clusters so each can pop in. */
  emojis: string[];
}

function splitGraphemes(value: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value), (part) => part.segment);
  }
  return Array.from(value);
}

/**
 * Splits emojis attached to the end of the dedication message so they can be
 * rendered after the words with a popping surprise animation.
 */
export function splitMessageEmoji(message: string): SplitMessage {
  const working = message.replace(/\s+$/u, "");
  const parts = splitGraphemes(working);
  let index = parts.length;
  while (index > 0) {
    const candidate = parts[index - 1] ?? "";
    if (/\p{Extended_Pictographic}/u.test(candidate)) {
      index -= 1;
    } else {
      break;
    }
  }
  if (index === parts.length) {
    return { text: working, emojis: [] };
  }
  return {
    text: parts.slice(0, index).join("").replace(/\s+$/u, ""),
    emojis: parts.slice(index),
  };
}
