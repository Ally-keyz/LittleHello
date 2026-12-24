import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "../test/renderApp.js";

describe("Dedication step", () => {
  it("shows accessible validation errors and then moves on to recording", async () => {
    const user = userEvent.setup();
    renderApp(["/create/dedication"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "A few words, then your voice." }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Add the recipient’s name.")).toBeInTheDocument();
    expect(screen.getByText("Add your name.")).toBeInTheDocument();
    expect(screen.getByText("Add a line for them.")).toBeInTheDocument();
    expect(screen.getByLabelText("Their name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Their name")).toHaveFocus();

    await user.type(screen.getByLabelText("Their name"), "  Amina ");
    await user.type(screen.getByLabelText("Your name"), "Sam");
    await user.type(
      screen.getByLabelText("One line for them"),
      "For Amina — may your day feel as bright as you make ours.",
    );

    expect(screen.queryByText("Add the recipient’s name.")).not.toBeInTheDocument();
    expect(screen.getByText(/^\d+ \/ 80$/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(
      () => {
        expect(
          screen.getByRole("heading", { level: 1, name: "Say it in your voice" }),
        ).toBeInTheDocument();
      },
      { timeout: 2500 },
    );
    expect(screen.getByText(/Amina/)).toBeInTheDocument();
  });

  it("shows the 80-character limit helper and count", async () => {
    renderApp(["/create/dedication"]);
    expect(
      await screen.findByRole("heading", { level: 1, name: "A few words, then your voice." }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Up to 80 characters/)).toBeInTheDocument();
    expect(screen.getByLabelText("One line for them")).toHaveAttribute("maxlength", "80");
  });

  it("attaches an emoji to the dedication message", async () => {
    const user = userEvent.setup();
    renderApp(["/create/dedication"]);
    await screen.findByRole("heading", { level: 1, name: "A few words, then your voice." });

    const textarea = screen.getByLabelText("One line for them");
    await user.type(textarea, "For you");
    await user.click(screen.getByRole("button", { name: "Add ❤️ to your message" }));
    expect(textarea).toHaveValue("For you❤️");
    await user.click(screen.getByRole("button", { name: "Add 🎉 to your message" }));
    expect(textarea).toHaveValue("For you❤️🎉");
  });
});
