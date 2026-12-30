import { z } from "zod";
import { LIMITS } from "./limits.js";
import { dedicationSchema, melodySlugSchema, occasionSchema, recipientNameSchema, senderNameSchema, volumeSchema } from "./schemas.js";
import { giftTemplateSchema } from "./templates.js";

export const GROUP_STATUSES = ["COLLECTING", "PUBLISHED"] as const;
export type GroupStatus = (typeof GROUP_STATUSES)[number];

/** Invitation deadline as an ISO-8601 timestamp, bounded to a sensible window. */
export const invitationDeadlineSchema = z
  .iso.datetime()
  .refine((value) => {
    const time = Date.parse(value);
    const now = Date.now();
    const min = now + LIMITS.groupInviteMinMinutes * 60_000;
    const max = now + LIMITS.groupInviteMaxDays * 86_400_000;
    return Number.isFinite(time) && time >= min && time <= max;
  }, `Choose an invitation deadline between ${LIMITS.groupInviteMinMinutes} minutes and ${LIMITS.groupInviteMaxDays} days from now.`);

export const maxContributorsSchema = z
  .number()
  .int()
  .min(LIMITS.groupMinContributors, `Invite at least ${LIMITS.groupMinContributors} people.`)
  .max(LIMITS.groupMaxContributors, `Up to ${LIMITS.groupMaxContributors} contributors are supported.`);

/** Configuration supplied when creating a Group Voice Surprise. */
export const createGroupSchema = z.object({
  occasion: occasionSchema,
  recipientName: recipientNameSchema,
  senderName: senderNameSchema,
  dedication: dedicationSchema,
  invitationDeadline: invitationDeadlineSchema,
  maxContributors: maxContributorsSchema,
  /** Defaults to true; set false to open the published gift without a PIN. */
  requirePin: z.boolean().optional(),
  /** Optional shared melody for the continuous final mix ("none" means voice only). */
  melodySlug: melodySlugSchema.optional(),
  musicVolume: volumeSchema.optional(),
  voiceVolume: volumeSchema.optional(),
  /** Optional recipient viewing template for the published surprise. */
  template: giftTemplateSchema.optional(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;

/** Editable fields while the group is still collecting. */
export const updateGroupSchema = z
  .object({
    invitationDeadline: invitationDeadlineSchema.optional(),
    maxContributors: maxContributorsSchema.optional(),
    dedication: dedicationSchema.optional(),
    template: giftTemplateSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Nothing to update.");

export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;

/** Metadata submitted by an invited contributor alongside their recording/photo. */
export const groupContributionMetadataSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Add your name.")
    .max(LIMITS.nameMax, `Keep your name to ${LIMITS.nameMax} characters or fewer.`),
  dedication: z
    .string()
    .trim()
    .max(LIMITS.dedicationMax, `Keep your dedication to ${LIMITS.dedicationMax} characters or fewer.`)
    .optional(),
  audioDurationMs: z
    .number()
    .int()
    .positive("Record a voice note first.")
    .max(LIMITS.groupContributionSecondsMax * 1000 + 1000, "Keep your recording under 60 seconds."),
});

export type GroupContributionMetadata = z.infer<typeof groupContributionMetadataSchema>;

export const reorderGroupContributionsSchema = z.object({
  contributionIds: z
    .array(z.string().min(1).max(120))
    .min(1, "Choose at least one contribution.")
    .max(LIMITS.groupMaxContributors, "Too many contributions."),
});

export type ReorderGroupContributionsInput = z.infer<typeof reorderGroupContributionsSchema>;

/** Public contribution shape shared by the collection dashboard and published gift. */
export interface GroupContributionView {
  id: string;
  order: number;
  displayName: string;
  dedication: string | null;
  audioDurationMs: number;
  imageUrl: string | null;
  createdAt: string;
}
