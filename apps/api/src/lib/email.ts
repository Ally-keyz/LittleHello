import type { FastifyBaseLogger } from "fastify";
import nodemailer from "nodemailer";
import type { AppEnv } from "../config/env.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<void>;
}

/** Development default: logs that an email would have been sent, never the body. */
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = "console";
  constructor(private readonly logger: Pick<FastifyBaseLogger, "info">) {}

  async send(message: EmailMessage): Promise<void> {
    this.logger.info(
      { to: message.to, subject: message.subject, provider: "console" },
      "Email suppressed in console mode (set EMAIL_PROVIDER=smtp to deliver)",
    );
  }
}

export class DisabledEmailProvider implements EmailProvider {
  readonly name = "disabled";
  async send(_message: EmailMessage): Promise<void> {
    // Intentionally does nothing.
  }
}

/** Minimal Resend HTTP provider — no SDK dependency, uses global fetch. */
export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
    });
    if (!response.ok) {
      throw new Error(`Resend rejected the email (status ${response.status}).`);
    }
  }
}

export interface SmtpOptions {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface MailTransport {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<unknown>;
}

function fallbackAliasFrom(configuredFrom: string, user: string): string {
  const match = configuredFrom.match(/^\s*(.*?)\s*<[^>]+>\s*$/);
  const displayName = match?.[1]?.trim() || "LittleHello";
  return `${displayName} <${user}>`;
}

/**
 * Gmail / generic SMTP delivery through nodemailer (STARTTLS on 587 by
 * default, implicit TLS on 465 when SMTP_SECURE=true). Gmail app passwords are
 * often copied with spaces — they are stripped automatically.
 *
 * Gmail only lets an authenticated account send as its own address or a
 * verified "Send mail as" alias. If SMTP_FROM is an unverified domain alias
 * (e.g. noreply@littlehello.com without an alias configured) Gmail rejects the
 * From header; we then retry once using the configured display name with the
 * authenticated Gmail address so delivery still works.
 */
export class SmtpEmailProvider implements EmailProvider {
  readonly name = "smtp";
  private readonly from: string;
  private readonly fallbackFrom: string;
  private readonly sendMail: MailTransport["sendMail"];

  constructor(options: SmtpOptions, transport?: MailTransport) {
    this.from = options.from;
    this.fallbackFrom = fallbackAliasFrom(options.from, options.user);
    if (transport) {
      this.sendMail = (mail) => transport.sendMail(mail);
    } else {
      const transporter = nodemailer.createTransport({
        host: options.host,
        port: options.port,
        secure: options.secure,
        requireTLS: !options.secure,
        auth: {
          user: options.user,
          pass: options.pass.replace(/\s+/g, ""),
        },
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 20_000,
      });
      this.sendMail = (mail) => transporter.sendMail(mail);
    }
  }

  async send(message: EmailMessage): Promise<void> {
    const mail = {
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    };
    try {
      await this.sendMail({ from: this.from, ...mail });
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      const aliasRejected =
        this.fallbackFrom !== this.from &&
        /(550|553|5\.7\.1|5\.7\.8|not owned|from address|alias|authenticated|permission)/i.test(text) &&
        !/Username and Password not accepted|BadCredentials|EAUTH/i.test(text);
      if (!aliasRejected) {
        throw error;
      }
      await this.sendMail({ from: this.fallbackFrom, ...mail });
    }
  }
}

export function createEmailProvider(
  env: AppEnv,
  logger: Pick<FastifyBaseLogger, "info">,
): EmailProvider {
  if (env.EMAIL_PROVIDER === "disabled") {
    return new DisabledEmailProvider();
  }
  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend.");
    }
    return new ResendEmailProvider(env.RESEND_API_KEY, env.EMAIL_FROM);
  }
  if (env.EMAIL_PROVIDER === "smtp") {
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
      throw new Error("SMTP_HOST, SMTP_USER and SMTP_PASS are required when EMAIL_PROVIDER=smtp.");
    }
    return new SmtpEmailProvider({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.SMTP_FROM ?? env.EMAIL_FROM,
    });
  }
  return new ConsoleEmailProvider(logger);
}
