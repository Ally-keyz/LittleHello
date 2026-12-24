import type { EmailMessage } from "./email.js";

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

export function buildGiftCreatedEmail(input: {
  publicUrl: string;
  to: string;
  recipientName: string;
  senderName: string;
  giftId: string;
  pin: string;
  managementToken: string;
}): EmailMessage {
  const base = trimTrailingSlash(input.publicUrl);
  const giftLink = `${base}/gift/${input.giftId}`;
  const manageLink = `${base}/manage/${input.managementToken}`;
  return {
    to: input.to,
    subject: `Your LittleHello gift for ${input.recipientName} is ready`,
    text: [
      `Hi ${input.senderName},`,
      "",
      `Your little moment for ${input.recipientName} is published.`,
      "",
      `Gift link: ${giftLink}`,
      `PIN: ${input.pin}`,
      "",
      "Anyone with the link and PIN can open the gift, so share them privately.",
      "",
      `Private management link (keep this to yourself — use it to see replies, re-read the PIN or delete the gift): ${manageLink}`,
      "",
      "— LittleHello",
    ].join("\n"),
  };
}

export function buildManagementReminderEmail(input: {
  publicUrl: string;
  to: string;
  recipientName: string;
  senderName: string;
  giftId: string;
  pin: string;
  managementToken: string;
}): EmailMessage {
  const base = trimTrailingSlash(input.publicUrl);
  const giftLink = `${base}/gift/${input.giftId}`;
  const manageLink = `${base}/manage/${input.managementToken}`;
  return {
    to: input.to,
    subject: `Your LittleHello management link for ${input.recipientName}`,
    text: [
      `Hi ${input.senderName},`,
      "",
      `Here is the private management link for your gift to ${input.recipientName}:`,
      manageLink,
      "",
      `Gift link: ${giftLink}`,
      `PIN: ${input.pin}`,
      "",
      "— LittleHello",
    ].join("\n"),
  };
}
