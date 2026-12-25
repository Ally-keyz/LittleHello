import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "../test/renderApp.js";

// The landing test never needs the audio bytes; keep the sample loader pending
// so no browser AudioContext is touched in jsdom.
vi.mock("../lib/audio/sampleVoice.js", () => ({
  loadSampleVoice: vi.fn(() => new Promise<Blob>(() => undefined)),
}));

describe("Landing page", () => {
  it("shows the wordmark, headline, one-line promise and exactly the two entry buttons", async () => {
    renderApp(["/"]);

    expect(await screen.findByRole("link", { name: "LittleHello home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Make a little moment matter." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Record your voice, add a melody and send it as a gift."),
    ).toBeInTheDocument();

    const make = screen.getByRole("link", { name: "Make a little moment" });
    expect(make).toHaveAttribute("href", "/create/occasion");
    expect(screen.getByRole("button", { name: "Hear a sample" })).toBeInTheDocument();
    expect(screen.getByText(/No app, and no account/)).toBeInTheDocument();
  });

  it("reveals a clearly-labelled sample card when asked", async () => {
    const user = userEvent.setup();
    renderApp(["/"]);

    await user.click(await screen.findByRole("button", { name: "Hear a sample" }));

    expect(screen.getByRole("button", { name: "Hide the sample" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Sample gift" })).toBeInTheDocument();
    expect(screen.getByText("A little sample")).toBeInTheDocument();
    expect(screen.getByText("Sample voice & melody")).toBeInTheDocument();
    expect(
      screen.getByText("For you — a little something to make today feel brighter."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play message" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hide the sample" }));
    await waitFor(
      () => {
        expect(screen.queryByRole("region", { name: "Sample gift" })).not.toBeInTheDocument();
      },
      { timeout: 1500 },
    );
  });
});

describe("Document metadata", () => {
  it("leaves the landing page indexable without a robots noindex tag", async () => {
    renderApp(["/"]);
    await screen.findByRole("heading", { level: 1, name: "Make a little moment matter." });
    expect(document.title).toBe("LittleHello — Make a little moment matter.");
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it("marks gift and management pages noindex and reveals no names in the title", async () => {
    renderApp(["/gift/demo"]);
    await screen.findByRole("heading", { level: 1, name: "Amina, someone made this for you." });
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(
      "noindex, nofollow",
    );
    expect(document.title).not.toContain("Amina");
    expect(document.title).not.toContain("Sam");
  });
});
