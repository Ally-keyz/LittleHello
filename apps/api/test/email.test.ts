import { describe, expect, it, vi } from "vitest";
import nodemailer from "nodemailer";
import { parseEnv } from "../src/config/env.js";
import {
  ConsoleEmailProvider,
  DisabledEmailProvider,
  ResendEmailProvider,
  SmtpEmailProvider,
  createEmailProvider,
  type MailTransport,
} from "../src/lib/email.js";
import { buildGiftCreatedEmail, buildManagementReminderEmail } from "../src/lib/emailTemplates.js";

const SMTP = {
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  user: "sender@gmail.com",
  pass: "abcd efgh ijkl mnop",
  from: "LittleHello <noreply@littlehello.com>",
} as const;

describe("email providers", () => {
  it("Resend provider posts the message with bearer auth and reports failures", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "email-1" }), { status: 200 }));
    const provider = new ResendEmailProvider("re_test_key", "LittleHello <hello@example.com>", fetchImpl);

    await provider.send({ to: "sam@example.com", subject: "Hi", text: "Body" });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_test_key" });
    expect(JSON.parse(String(init.body))).toEqual({
      from: "LittleHello <hello@example.com>",
      to: ["sam@example.com"],
      subject: "Hi",
      text: "Body",
    });

    const failing = new ResendEmailProvider(
      "re_test_key",
      "LittleHello <hello@example.com>",
      vi.fn(async () => new Response("nope", { status: 422 })),
    );
    await expect(
      failing.send({ to: "sam@example.com", subject: "Hi", text: "Body" }),
    ).rejects.toThrow("status 422");
  });

  it("Resend provider includes the branded HTML alternative when present", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "email-1" }), { status: 200 }));
    const provider = new ResendEmailProvider("re_test_key", "LittleHello <hello@example.com>", fetchImpl);
    await provider.send({
      to: "sam@example.com",
      subject: "Hi",
      text: "Plain",
      html: "<p>Branded</p>",
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      text: "Plain",
      html: "<p>Branded</p>",
    });
  });

  it("console and disabled providers never log the message body", async () => {
    const info = vi.fn();
    const consoleProvider = new ConsoleEmailProvider({ info });
    await consoleProvider.send({ to: "sam@example.com", subject: "Your gift", text: "PIN: 4821" });
    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(info.mock.calls[0])).not.toContain("4821");

    await expect(
      new DisabledEmailProvider().send({ to: "sam@example.com", subject: "Hi", text: "Body" }),
    ).resolves.toBeUndefined();
  });

  it("SMTP provider sends from SMTP_FROM with text and HTML through the injected transport", async () => {
    const sent: Array<Parameters<MailTransport["sendMail"]>[0]> = [];
    const transport: MailTransport = {
      async sendMail(options) {
        sent.push(options);
        return { accepted: [options.to] };
      },
    };
    const provider = new SmtpEmailProvider(SMTP, transport);

    await provider.send({
      to: "sam@example.com",
      subject: "Your gift",
      text: "Plain body",
      html: "<p>Branded body</p>",
    });

    expect(provider.name).toBe("smtp");
    expect(sent).toEqual([
      {
        from: "LittleHello <noreply@littlehello.com>",
        to: "sam@example.com",
        subject: "Your gift",
        text: "Plain body",
        html: "<p>Branded body</p>",
      },
    ]);
  });

  it("SMTP provider retries once with the Gmail account as From when the alias is rejected", async () => {
    const sent: Array<Parameters<MailTransport["sendMail"]>[0]> = [];
    const transport: MailTransport = {
      async sendMail(options) {
        sent.push(options);
        if (sent.length === 1) {
          throw new Error("Mail command failed: 550 5.7.1 From address not owned by user");
        }
        return { accepted: [options.to] };
      },
    };
    const provider = new SmtpEmailProvider(SMTP, transport);

    await provider.send({ to: "sam@example.com", subject: "Hi", text: "Plain", html: "<p>HTML</p>" });

    expect(sent).toHaveLength(2);
    expect(sent[0]?.from).toBe("LittleHello <noreply@littlehello.com>");
    expect(sent[1]?.from).toBe("LittleHello <sender@gmail.com>");
    expect(sent[1]).toMatchObject({
      to: "sam@example.com",
      subject: "Hi",
      text: "Plain",
      html: "<p>HTML</p>",
    });
  });

  it("SMTP provider does not retry alias fallback on rejected credentials", async () => {
    const sendMail = vi.fn(async () => {
      throw new Error(
        "Invalid login: 535-5.7.8 Username and Password not accepted. BadCredentials EAUTH",
      );
    });
    const provider = new SmtpEmailProvider(SMTP, { sendMail });

    await expect(
      provider.send({ to: "sam@example.com", subject: "Hi", text: "Plain" }),
    ).rejects.toThrow("Username and Password not accepted");
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("creates a Gmail STARTTLS transport with app-password spaces stripped", async () => {
    const fakeSendMail = vi.fn(async () => ({ accepted: ["sam@example.com"] }));
    const createTransport = vi
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({ sendMail: fakeSendMail } as never);
    try {
      const env = parseEnv({
        NODE_ENV: "test",
        MONGODB_URI: "mongodb://127.0.0.1:27017/littlehello_test",
        EMAIL_PROVIDER: "smtp",
        SMTP_HOST: "smtp.gmail.com",
        SMTP_PORT: "587",
        SMTP_SECURE: "false",
        SMTP_USER: "sender@gmail.com",
        SMTP_PASS: "abcd efgh ijkl mnop",
        SMTP_FROM: "LittleHello <noreply@littlehello.com>",
      });
      const provider = createEmailProvider(env, { info: vi.fn() });
      expect(provider.name).toBe("smtp");

      expect(createTransport).toHaveBeenCalledTimes(1);
      const options = createTransport.mock.calls[0]?.[0] as unknown as {
        host: string;
        port: number;
        secure: boolean;
        requireTLS: boolean;
        auth: { user: string; pass: string };
      };
      expect(options).toMatchObject({
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        requireTLS: true,
        auth: { user: "sender@gmail.com", pass: "abcdefghijklmnop" },
      });

      await provider.send({ to: "sam@example.com", subject: "Hi", text: "Plain", html: "<p>Hi</p>" });
      expect(fakeSendMail).toHaveBeenCalledWith({
        from: "LittleHello <noreply@littlehello.com>",
        to: "sam@example.com",
        subject: "Hi",
        text: "Plain",
        html: "<p>Hi</p>",
      });
    } finally {
      createTransport.mockRestore();
    }
  });
});

describe("branded email templates", () => {
  const baseInput = {
    publicUrl: "https://littlehello.example/",
    to: "sam@example.com",
    recipientName: "Amina",
    senderName: "Sam",
    giftId: "gift-1",
    managementToken: "manage-secret",
  };

  it("gift-created email includes the links, PIN card and branded HTML in the site palette", () => {
    const created = buildGiftCreatedEmail({ ...baseInput, pin: "4821" });

    expect(created.to).toBe("sam@example.com");
    expect(created.subject).toContain("Amina");
    expect(created.text).toContain("https://littlehello.example/gift/gift-1");
    expect(created.text).toContain("PIN: 4821");
    expect(created.text).toContain("https://littlehello.example/manage/manage-secret");

    const html = created.html ?? "";
    expect(html).toContain("<!doctype html>");
    // Branded: site palette (orange accent, ink, paper, soft accent) and wordmark.
    expect(html).toContain("#f25a1c");
    expect(html).toContain("#c2410c");
    expect(html).toContain("#faf7f4");
    expect(html).toContain("#fff1e8");
    expect(html).toContain("#0b0908");
    expect(html).toContain('LittleHello<span style="color:#f25a1c;">.</span>');
    // Structure: CTA button, link box, PIN card, management link and footer.
    expect(html).toContain('href="https://littlehello.example/gift/gift-1"');
    expect(html).toContain('href="https://littlehello.example/manage/manage-secret"');
    expect(html).toContain("PIN to open");
    expect(html).toContain("4821");
    expect(html).toContain("Private management link");
    expect(html).toContain("border-radius:16px");
  });

  it("management reminder email is branded and carries both links and the PIN", () => {
    const reminder = buildManagementReminderEmail({ ...baseInput, pin: "4821" });

    expect(reminder.text).toContain("https://littlehello.example/manage/manage-secret");
    expect(reminder.text).toContain("PIN: 4821");
    const html = reminder.html ?? "";
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("#f25a1c");
    expect(html).toContain('href="https://littlehello.example/manage/manage-secret"');
    expect(html).toContain('href="https://littlehello.example/gift/gift-1"');
    expect(html).toContain("4821");
    expect(html).toContain("border:1px dashed #c9b8ad");
  });

  it("omits PIN cards for gifts published without a PIN and escapes user text", () => {
    const input = {
      ...baseInput,
      recipientName: `Amina <b>& "friends"</b>`,
      senderName: "Sam <script>",
      pin: null,
    };
    const created = buildGiftCreatedEmail(input);
    expect(created.subject).toContain(`Amina <b>& "friends"</b>`);
    expect(created.text).toContain("No PIN needed");
    expect(created.text).not.toContain("PIN:");
    expect(created.text).not.toContain("PIN: null");

    const html = created.html ?? "";
    expect(html).toContain("No PIN needed");
    expect(html).toContain("Anyone with the gift link can open it");
    expect(html).not.toContain("PIN to open");
    expect(html).not.toContain(">null<");
    // Untrusted names are escaped in the HTML body, never injected raw.
    expect(html).toContain("Amina &lt;b&gt;&amp; &quot;friends&quot;&lt;/b&gt;");
    expect(html).toContain("Sam &lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>&");
    expect(html).toContain('href="https://littlehello.example/gift/gift-1"');
    expect(html).toContain('href="https://littlehello.example/manage/manage-secret"');

    const reminder = buildManagementReminderEmail(input);
    expect(reminder.text).toContain("No PIN needed");
    expect(reminder.text).not.toContain("PIN:");
    expect(reminder.html ?? "").toContain("No PIN needed");
    expect(reminder.html ?? "").not.toContain("PIN to open");
  });
});
