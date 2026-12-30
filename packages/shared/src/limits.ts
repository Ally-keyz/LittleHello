/** Product limits shared by the API, the web app and tests. */
export const LIMITS = {
  /** Dedication shown on the gift card (one line, 80 characters max). */
  dedicationMax: 80,
  /** Recipient and sender display names. */
  nameMax: 40,
  /** Sender's email address. */
  emailMax: 254,
  /** Sender voice recording. */
  recordingSecondsMax: 60,
  /** Smallest useful take; protects against accidental instant taps. */
  recordingSecondsMin: 0.5,
  /** Upload cap for a sender voice note. */
  uploadBytesMax: 10 * 1024 * 1024,
  /** Upload cap for each optional gift photo. */
  giftImageBytesMax: 8 * 1024 * 1024,
  /** Maximum optional photos attached to one gift. */
  giftImagesMax: 6,
  /** Recipient voice reply. */
  replySecondsMax: 30,
  replyTextMax: 280,
  replyEmojiMax: 16,
  /** Storage lifetime per plan. */
  freeStorageDays: 30,
  fullMomentStorageDays: 365,
  /** Length of the placeholder melody loop (metadata only; the synth loops). */
  placeholderMelodyDurationMs: 72_000,
  /** Sanity bound for how long a signed audio URL may live. */
  signedUrlTtlSecondsMin: 30,
  signedUrlTtlSecondsMax: 900,
  signedUrlTtlSecondsDefault: 300,
  /** Group Voice Surprise limits. */
  groupMinContributors: 2,
  groupMaxContributors: 12,
  /** Invitation deadline must be in the future (at least 5 minutes out). */
  groupInviteMinMinutes: 5,
  /** Maximum invitation window. */
  groupInviteMaxDays: 30,
  /** Each contributor's voice note (60 s, same as the sender recording). */
  groupContributionSecondsMax: 60,
  /** Optional photo per contribution. */
  groupContributionImagesMax: 1,
} as const;
