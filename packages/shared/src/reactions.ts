import { z } from "zod";

/**
 * A WhatsApp-style set of emoji reactions. Labels are used for accessible
 * names and management summaries ("Reacted with love").
 */
export const REACTIONS = [
  { emoji: "❤️", label: "Love" },
  { emoji: "😂", label: "Laugh" },
  { emoji: "😍", label: "Heart eyes" },
  { emoji: "🥰", label: "Smitten" },
  { emoji: "😘", label: "Kiss" },
  { emoji: "😊", label: "Smile" },
  { emoji: "😉", label: "Wink" },
  { emoji: "🤗", label: "Hug" },
  { emoji: "🥳", label: "Party" },
  { emoji: "🤩", label: "Star-struck" },
  { emoji: "😮", label: "Surprised" },
  { emoji: "😅", label: "Relieved" },
  { emoji: "😢", label: "Moved" },
  { emoji: "😭", label: "Crying" },
  { emoji: "😔", label: "Sorry" },
  { emoji: "🙏", label: "Thankful" },
  { emoji: "👏", label: "Clap" },
  { emoji: "👍", label: "Thumbs up" },
  { emoji: "👎", label: "Thumbs down" },
  { emoji: "💪", label: "Strong" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "✨", label: "Sparkles" },
  { emoji: "🌟", label: "Star" },
  { emoji: "💯", label: "Hundred" },
  { emoji: "🎉", label: "Celebrate" },
  { emoji: "🥂", label: "Cheers" },
  { emoji: "🎁", label: "Gift" },
  { emoji: "💕", label: "Two hearts" },
  { emoji: "💔", label: "Heartbreak" },
  { emoji: "👀", label: "Eyes" },
] as const;

export type ReactionEmoji = (typeof REACTIONS)[number]["emoji"];

export const reactionEmojiSchema = z.enum(
  REACTIONS.map((reaction) => reaction.emoji) as [ReactionEmoji, ...ReactionEmoji[]],
  { error: "Choose a reaction." },
);
