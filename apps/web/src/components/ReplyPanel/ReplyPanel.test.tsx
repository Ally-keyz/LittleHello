import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@testing-library/react";
import { ReplyPanel } from "./ReplyPanel.js";
import { getRepliesForGift, resetMockStoreForTests } from "../../lib/mock/store.js";

describe("ReplyPanel", () => {
  it("shows who receives the reply with free direct-delivery wording", () => {
    render(
      <ReplyPanel
        giftId="gift-1"
        senderName="Sam"
        plan="FREE"
        initialMode="TEXT"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Reply to Sam" })).toBeInTheDocument();
    expect(screen.getByText("To")).toBeInTheDocument();
    expect(
      screen.getByText("Sam will receive this as soon as you send it."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/upgrade|free gift/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send note" })).toBeDisabled();
  });

  it("shows the direct-delivery wording on a Full moment", () => {
    render(
      <ReplyPanel
        giftId="gift-1"
        senderName="Sam"
        plan="FULL_MOMENT"
        initialMode="REACTION"
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Sam will receive this as soon as you send it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send reaction" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Love" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fire" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Celebrate" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { pressed: false }).length).toBeGreaterThanOrEqual(25);
  });

  it("sends a note, shows the paper-plane confirmation, and lets the recipient delete it", async () => {
    const user = userEvent.setup();
    resetMockStoreForTests();
    const onClose = vi.fn();
    const onSent = vi.fn();

    render(
      <ReplyPanel
        giftId="gift-1"
        senderName="Sam"
        plan="FREE"
        initialMode="TEXT"
        onClose={onClose}
        onSent={onSent}
      />,
    );

    await user.type(screen.getByLabelText("Your note"), "  Thank you for this.  ");
    await user.click(screen.getByRole("button", { name: "Send note" }));

    expect(screen.getByText("Sending your reply…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close reply" })).toBeDisabled();

    await waitFor(
      () => {
        expect(screen.getByText("Your reply is on its way.")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(screen.getByText("Sam can open it from their private link.")).toBeInTheDocument();
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(getRepliesForGift("gift-1")).toHaveLength(1);
    expect(getRepliesForGift("gift-1")[0]?.text).toBe("Thank you for this.");

    await user.click(screen.getByRole("button", { name: "Delete my reply" }));
    await waitFor(() => {
      expect(screen.getByText("Your reply was deleted.")).toBeInTheDocument();
    });
    expect(getRepliesForGift("gift-1")).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports keyboard tab switching and validates tab semantics", async () => {
    const user = userEvent.setup();
    render(
      <ReplyPanel
        giftId="gift-2"
        senderName="Sam"
        plan="FREE"
        initialMode="VOICE"
        onClose={vi.fn()}
      />,
    );

    const voiceTab = screen.getByRole("tab", { name: "Voice" });
    expect(voiceTab).toHaveAttribute("aria-selected", "true");
    voiceTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Note" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Note" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Reaction" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Send reaction" })).toBeDisabled();
  });
});
