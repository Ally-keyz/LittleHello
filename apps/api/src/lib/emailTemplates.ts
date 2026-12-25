import type { EmailMessage } from "./email.js";

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Same palette as apps/web/src/styles/tokens.css (light LittleHello theme).
const COLORS = {
  pageBg: "#faf7f4",
  surface: "#ffffff",
  surfaceRaised: "#faf7f4",
  border: "#e7dcd5",
  ink: "#0b0908",
  muted: "#6b5e57",
  accentText: "#c2410c",
  accentFill: "#f25a1c",
  accentSoft: "#fff1e8",
  accentBorder: "#f4c8a8",
} as const;

const FONT_BODY = "'TASA Orbiter', 'Segoe UI', Helvetica, Arial, sans-serif";
const FONT_MONO = "'Geist Mono', 'SFMono-Regular', Consolas, 'Courier New', monospace";

function brandHeader(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td style="padding:22px 26px 0 26px;">
        <span style="font-family:${FONT_BODY};font-size:21px;font-weight:800;letter-spacing:-0.04em;color:${COLORS.ink};">LittleHello<span style="color:${COLORS.accentFill};">.</span></span>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 26px 0 26px;">
        <div style="width:44px;height:4px;border-radius:999px;background-color:${COLORS.accentFill};font-size:0;line-height:0;">&nbsp;</div>
      </td>
    </tr>
  </table>`;
}

function footer(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td style="padding:20px 26px 24px 26px;border-top:1px solid ${COLORS.border};">
        <p style="margin:0;font-family:${FONT_BODY};font-size:12px;line-height:1.5;color:${COLORS.muted};">
          Made with <span style="color:${COLORS.accentFill};font-weight:700;">LittleHello</span> — a voice gift, made personal. Share it privately.
        </p>
      </td>
    </tr>
  </table>`;
}

function layout(options: { preheader: string; heading: string; bodyHtml: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(options.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:${COLORS.pageBg};color:${COLORS.ink};font-family:${FONT_BODY};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(options.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COLORS.pageBg};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:${COLORS.surface};border:1px solid ${COLORS.border};border-radius:16px;">
          ${brandHeader()}
          <tr>
            <td style="padding:18px 26px 6px 26px;">
              <h1 style="margin:0 0 14px 0;font-family:${FONT_BODY};font-size:26px;line-height:1.12;letter-spacing:-0.035em;font-weight:800;color:${COLORS.ink};">${escapeHtml(options.heading)}</h1>
              ${options.bodyHtml}
            </td>
          </tr>
          ${footer()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function paragraph(html: string, muted = false): string {
  return `<p style="margin:0 0 12px 0;font-family:${FONT_BODY};font-size:15px;line-height:1.55;color:${muted ? COLORS.muted : COLORS.ink};">${html}</p>`;
}

function label(text: string): string {
  return `<div style="margin:0 0 8px 0;font-family:${FONT_MONO};font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${COLORS.accentText};">${escapeHtml(text)}</div>`;
}

function button(url: string, text: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px 0;">
    <tr>
      <td align="center" bgcolor="${COLORS.accentFill}" style="border-radius:12px;background-color:${COLORS.accentFill};">
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="display:inline-block;padding:13px 22px;font-family:${FONT_BODY};font-size:14px;font-weight:700;line-height:1;color:${COLORS.ink};text-decoration:none;border-radius:12px;">${escapeHtml(text)}</a>
      </td>
    </tr>
  </table>`;
}

function urlBox(url: string): string {
  return `<div style="margin:0 0 16px 0;padding:10px 12px;border-radius:12px;border:1px solid ${COLORS.border};background-color:${COLORS.surfaceRaised};font-family:${FONT_MONO};font-size:12px;line-height:1.45;color:${COLORS.muted};word-break:break-all;">${escapeHtml(url)}</div>`;
}

function pinCard(pin: string | null | undefined): string {
  if (pin) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;">
      <tr>
        <td style="padding:14px 16px;border-radius:12px;border:1px solid ${COLORS.accentBorder};background-color:${COLORS.accentSoft};">
          <div style="margin:0 0 4px 0;font-family:${FONT_MONO};font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${COLORS.accentText};">PIN to open</div>
          <div style="margin:0;font-family:${FONT_MONO};font-size:25px;font-weight:700;letter-spacing:0.34em;color:${COLORS.ink};">${escapeHtml(pin)}</div>
          <div style="margin:6px 0 0 0;font-family:${FONT_BODY};font-size:12px;line-height:1.45;color:${COLORS.muted};">Share the gift link and this PIN together, only with your recipient.</div>
        </td>
      </tr>
    </table>`;
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;">
    <tr>
      <td style="padding:14px 16px;border-radius:12px;border:1px solid ${COLORS.accentBorder};background-color:${COLORS.accentSoft};">
        <div style="margin:0 0 4px 0;font-family:${FONT_MONO};font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${COLORS.accentText};">No PIN needed</div>
        <div style="margin:0;font-family:${FONT_BODY};font-size:14px;line-height:1.5;color:${COLORS.ink};">Anyone with the gift link can open it, so share it privately with your recipient.</div>
      </td>
    </tr>
  </table>`;
}

function managementBox(manageLink: string, note: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px 0;">
    <tr>
      <td style="padding:16px;border-radius:12px;border:1px dashed #c9b8ad;background-color:${COLORS.surfaceRaised};">
        ${label("Private management link")}
        <p style="margin:0 0 12px 0;font-family:${FONT_BODY};font-size:13px;line-height:1.5;color:${COLORS.muted};">${escapeHtml(note)}</p>
        ${button(manageLink, "Open management")}
        ${urlBox(manageLink)}
      </td>
    </tr>
  </table>`;
}

export interface GiftEmailInput {
  publicUrl: string;
  to: string;
  recipientName: string;
  senderName: string;
  giftId: string;
  pin: string | null;
  managementToken: string;
}

export function buildGiftCreatedEmail(input: GiftEmailInput): EmailMessage {
  const base = trimTrailingSlash(input.publicUrl);
  const giftLink = `${base}/gift/${input.giftId}`;
  const manageLink = `${base}/manage/${input.managementToken}`;
  const recipient = escapeHtml(input.recipientName);
  const sender = escapeHtml(input.senderName);
  const hasPin = Boolean(input.pin);

  const bodyHtml = [
    paragraph(`Hi ${sender},`),
    paragraph(
      `Your little moment for <strong style="font-weight:700;color:${COLORS.ink};">${recipient}</strong> is published. Send them the private link below — we’ve kept a copy of everything here for you.`,
    ),
    label("Your gift link"),
    button(giftLink, "Open the gift"),
    urlBox(giftLink),
    pinCard(input.pin),
    managementBox(
      manageLink,
      "Keep this to yourself — use it to see when the gift is opened, read replies, check the PIN and delete the gift.",
    ),
  ].join("\n");

  return {
    to: input.to,
    subject: `Your LittleHello gift for ${input.recipientName} is ready`,
    text: [
      `Hi ${input.senderName},`,
      "",
      `Your little moment for ${input.recipientName} is published.`,
      "",
      `Gift link: ${giftLink}`,
      ...(hasPin
        ? [
            `PIN: ${input.pin}`,
            "",
            "Anyone with the link and PIN can open the gift, so share them privately.",
          ]
        : [
            "No PIN needed — anyone with the gift link can open it, so share it privately.",
          ]),
      "",
      "Private management link (keep this to yourself — use it to see when the gift is opened, read replies, check the PIN and delete the gift):",
      manageLink,
      "",
      "— LittleHello",
    ].join("\n"),
    html: layout({
      preheader: hasPin
        ? "Your gift link, PIN and private management link are inside."
        : "Your gift link and private management link are inside.",
      heading: "Your little moment is ready.",
      bodyHtml,
    }),
  };
}

export function buildManagementReminderEmail(input: GiftEmailInput): EmailMessage {
  const base = trimTrailingSlash(input.publicUrl);
  const giftLink = `${base}/gift/${input.giftId}`;
  const manageLink = `${base}/manage/${input.managementToken}`;
  const recipient = escapeHtml(input.recipientName);
  const sender = escapeHtml(input.senderName);
  const hasPin = Boolean(input.pin);

  const bodyHtml = [
    paragraph(`Hi ${sender},`),
    paragraph(
      `Here is the private management link for your gift to <strong style="font-weight:700;color:${COLORS.ink};">${recipient}</strong>. Keep it to yourself — it lets you see opens, read replies and delete the gift.`,
    ),
    managementBox(manageLink, "Open your management page any time from this private link."),
    label("Your gift link"),
    button(giftLink, "Open the gift"),
    urlBox(giftLink),
    pinCard(input.pin),
  ].join("\n");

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
      ...(hasPin ? [`PIN: ${input.pin}`] : ["No PIN needed — anyone with the gift link can open it."]),
      "",
      "— LittleHello",
    ].join("\n"),
    html: layout({
      preheader: "Your private management link and gift link are inside.",
      heading: "Your private management link.",
      bodyHtml,
    }),
  };
}
