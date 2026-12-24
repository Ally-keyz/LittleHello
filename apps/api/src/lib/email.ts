import type { FastifyBaseLogger } from "fastify";
import type { AppEnv } from "../config/env.js";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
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
      "Email suppressed in console mode (set EMAIL_PROVIDER=resend to deliver)",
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
      }),
    });
    if (!response.ok) {
      throw new Error(`Resend rejected the email (status ${response.status}).`);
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
  return new ConsoleEmailProvider(logger);
}
