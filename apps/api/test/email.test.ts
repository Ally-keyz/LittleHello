import { describe, expect, it, vi } from "vitest";
import { ConsoleEmailProvider, DisabledEmailProvider, ResendEmailProvider } from "../src/lib/email.js";
import { buildGiftCreatedEmail, buildManagementReminderEmail } from "../src/lib/emailTemplates.js";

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

  it("gift templates include the gift link, PIN and management link", () => {
    const input = {
      publicUrl: "https://littlehello.example/",
      to: "sam@example.com",
      recipientName: "Amina",
      senderName: "Sam",
      giftId: "gift-1",
      pin: "4821",
      managementToken: "manage-secret",
    };
    const created = buildGiftCreatedEmail(input);
    expect(created.to).toBe("sam@example.com");
    expect(created.subject).toContain("Amina");
    expect(created.text).toContain("https://littlehello.example/gift/gift-1");
    expect(created.text).toContain("PIN: 4821");
    expect(created.text).toContain("https://littlehello.example/manage/manage-secret");

    const reminder = buildManagementReminderEmail(input);
    expect(reminder.text).toContain("https://littlehello.example/manage/manage-secret");
    expect(reminder.text).toContain("PIN: 4821");
  });
});
