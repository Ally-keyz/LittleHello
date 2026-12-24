import { z } from "zod";
import { LIMITS } from "./limits.js";
import { OCCASIONS } from "./occasions.js";
import { PLANS } from "./plans.js";

export const occasionSchema = z.enum(OCCASIONS, {
  error: "Choose an occasion.",
});

export const planSchema = z.enum(PLANS, {
  error: "Choose a plan.",
});

export const recipientNameSchema = z
  .string()
  .trim()
  .min(1, "Add the recipient’s name.")
  .max(LIMITS.nameMax, `Keep the name to ${LIMITS.nameMax} characters or fewer.`);

export const senderNameSchema = z
  .string()
  .trim()
  .min(1, "Add your name.")
  .max(LIMITS.nameMax, `Keep the name to ${LIMITS.nameMax} characters or fewer.`);

export const dedicationSchema = z
  .string()
  .trim()
  .min(1, "Add a line for them.")
  .max(LIMITS.dedicationMax, `Keep the dedication to ${LIMITS.dedicationMax} characters or fewer.`);

export const dedicationStepSchema = z.object({
  recipientName: recipientNameSchema,
  senderName: senderNameSchema,
  dedication: dedicationSchema,
});

export type DedicationStepInput = z.infer<typeof dedicationStepSchema>;

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .max(LIMITS.emailMax, "That email address is too long.")
  .pipe(z.email("Enter a valid email address."))
  .transform((value) => value.toLowerCase());

export const volumeSchema = z
  .number()
  .finite()
  .min(0, "Volume cannot be below 0.")
  .max(1, "Volume cannot be above 1.");

export const melodySlugSchema = z
  .string()
  .min(1, "Choose a melody.")
  .max(80, "That melody reference is too long.")
  .regex(/^[a-z0-9-]+$/, "That melody reference is not valid.");

export const giftDraftSchema = dedicationStepSchema.extend({
  occasion: occasionSchema,
  melodySlug: melodySlugSchema,
  musicVolume: volumeSchema,
  voiceVolume: volumeSchema,
  plan: planSchema,
});

export type GiftDraftInput = z.infer<typeof giftDraftSchema>;

export const createGiftSchema = giftDraftSchema.extend({
  senderEmail: emailSchema,
});

export type CreateGiftInput = z.infer<typeof createGiftSchema>;

export const replyTextSchema = z
  .string()
  .trim()
  .min(1, "Write a few words first.")
  .max(LIMITS.replyTextMax, `Keep the note to ${LIMITS.replyTextMax} characters or fewer.`);

export type DedicationFieldErrors = Partial<
  Record<"recipientName" | "senderName" | "dedication", string>
>;

/** Flatten the first Zod issue per field for accessible inline errors. */
export function fieldErrors<T extends string>(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Partial<Record<T, string>> {
  const result: Partial<Record<T, string>> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in result)) {
      result[key as T] = issue.message;
    }
  }
  return result;
}
