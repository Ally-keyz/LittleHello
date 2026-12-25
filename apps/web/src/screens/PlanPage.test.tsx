import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "../test/renderApp.js";
import {
  DRAFT_STORAGE_KEY,
  createEmptyDraft,
  loadPersistedDraft,
  persistDraft,
} from "../state/draftPersistence.js";

afterEach(() => {
  window.sessionStorage.clear();
});

describe("PlanPage optional PIN", () => {
  it("requires the PIN by default and lets the sender turn it off", async () => {
    const user = userEvent.setup();
    renderApp(["/create/plan"]);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Choose how to send it" }),
    ).toBeInTheDocument();

    const toggle = screen.getByRole("switch", { name: "Require a 4-digit PIN to open" });
    expect(toggle).toBeChecked();
    expect(
      screen.getByText(/you’ll share a PIN together with the gift link/),
    ).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(
      screen.getByText(/no PIN needed; anyone with the gift link can open it/),
    ).toBeInTheDocument();
    expect(loadPersistedDraft().requirePin).toBe(false);
    expect(
      JSON.parse(window.sessionStorage.getItem(DRAFT_STORAGE_KEY) ?? "{}"),
    ).toMatchObject({ requirePin: false });
  });

  it("restores a saved no-PIN choice", async () => {
    persistDraft({ ...createEmptyDraft(), requirePin: false });
    renderApp(["/create/plan"]);
    const toggle = await screen.findByRole("switch", {
      name: "Require a 4-digit PIN to open",
    });
    expect(toggle).not.toBeChecked();
  });

  it("treats drafts saved before the toggle existed as PIN-protected", async () => {
    const legacy = { ...createEmptyDraft() } as Record<string, unknown>;
    delete legacy.requirePin;
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(legacy));

    expect(loadPersistedDraft().requirePin).toBe(true);
    renderApp(["/create/plan"]);
    const toggle = await screen.findByRole("switch", {
      name: "Require a 4-digit PIN to open",
    });
    expect(toggle).toBeChecked();
  });
});
