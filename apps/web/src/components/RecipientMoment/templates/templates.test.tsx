import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { GiftTemplate } from "@littlehello/shared";
import type { GiftMixController } from "../../../lib/audio/useGiftMix.js";
import type { Gift } from "../../../lib/models.js";
import { ListenContent } from "../ListenContent.js";
import { TemplatePicker } from "../../TemplatePicker/TemplatePicker.js";

function makeGift(template?: GiftTemplate): Gift {
  return {
    id: "gift-tpl-1",
    managementToken: "tok",
    pin: "1234",
    occasion: "birthday",
    plan: "FREE",
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "Wishing you the brightest year ahead!",
    senderEmail: "sam@example.com",
    melodySlug: "none",
    melodyExternal: null,
    musicVolume: 0.35,
    voiceVolume: 1,
    createdAt: "2026-12-30T10:00:00Z",
    publishedAt: "2026-12-30T10:00:00Z",
    expiresAt: "2027-01-30T10:00:00Z",
    firstOpenedAt: null,
    lastOpenedAt: null,
    openCount: 0,
    upgradedAt: null,
    voiceDurationMs: 12_000,
    hasStoredVoice: true,
    images: ["https://images.example/photo-1.png"],
    ...(template ? { template } : {}),
  };
}

function makeMix(overrides: Partial<GiftMixController> = {}): GiftMixController {
  return {
    playing: false,
    ended: false,
    currentTimeMs: 3000,
    durationMs: 12000,
    levels: [0.3, 0.7, 0.5],
    error: null,
    unlock: vi.fn(),
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    toggle: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("Recipient viewing templates", () => {
  it.each<GiftTemplate>([
    "love_letter",
    "music_player",
    "memory_scrapbook",
    "luxury_gift",
    "celebration",
  ])("renders %s template with names, dedication, photos and shared audio toggle", async (tpl) => {
    const user = userEvent.setup();
    const mix = makeMix();

    const { container } = render(
      <MemoryRouter>
        <ListenContent
          gift={makeGift(tpl)}
          mix={mix}
          embedded={false}
          live
          branded
          occasionLabel="Birthday"
          Heading="h1"
        />
      </MemoryRouter>,
    );

    expect(container.querySelector(`[data-template="${tpl}"]`)).toBeInTheDocument();
    expect(screen.getAllByText(/Amina/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sam/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Wishing you the brightest year ahead!/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reply with your voice" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Play message" }));
    expect(mix.toggle).toHaveBeenCalledTimes(1);
  });

  it("renders legacy gifts without template metadata using the classic layout", () => {
    const { container } = render(
      <MemoryRouter>
        <ListenContent
          gift={makeGift(undefined)}
          mix={makeMix()}
          embedded={false}
          live
          branded
          occasionLabel="Birthday"
          Heading="h1"
        />
      </MemoryRouter>,
    );

    expect(container.querySelector("[data-template]")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "From Sam" })).toBeInTheDocument();
  });

  it("allows selecting and switching templates in TemplatePicker", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<TemplatePicker value="classic" onChange={onChange} />);
    await user.click(screen.getByRole("radio", { name: /Luxury Gift/i }));
    expect(onChange).toHaveBeenCalledWith("luxury_gift");
    await user.click(screen.getByRole("radio", { name: /Love Letter/i }));
    expect(onChange).toHaveBeenCalledWith("love_letter");
  });
});
