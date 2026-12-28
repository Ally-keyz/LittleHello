import { afterEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaintPalette } from "./PaintPalette.js";
import { applyPaintTheme } from "../../lib/paintPalette.js";

afterEach(() => {
  applyPaintTheme("white");
});

describe("PaintPalette", () => {
  it("paints the background from a blob and remembers the choice", async () => {
    const user = userEvent.setup();
    render(<PaintPalette />);

    await user.click(screen.getByRole("button", { name: "Open paint palette" }));
    expect(screen.getByText("Tap a paint blob")).toBeInTheDocument();

    const pink = screen.getByRole("button", { name: "Paint the background pink" });
    await user.click(pink);

    expect(pink).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe("#ff9fd4");
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe("#ff9fd4");
    expect(window.localStorage.getItem("littlehello.paint-theme.v1")).toBe("pink");
    expect(screen.getByRole("status")).toHaveTextContent("Pink background selected");
  });

  it("restores the default white tokens when white is chosen", async () => {
    const user = userEvent.setup();
    render(<PaintPalette />);

    await user.click(screen.getByRole("button", { name: "Open paint palette" }));
    await user.click(screen.getByRole("button", { name: "Paint the background blue" }));
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe("#5c8dff");

    await user.click(screen.getByRole("button", { name: "Paint the background white" }));
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe("");
    expect(window.localStorage.getItem("littlehello.paint-theme.v1")).toBe("white");
  });

  it("applies a saved theme on mount", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("littlehello.paint-theme.v1", "black");
    render(<PaintPalette />);

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe("#171415");
    });
    await user.click(screen.getByRole("button", { name: "Open paint palette" }));
    expect(screen.getByRole("button", { name: "Paint the background black" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    render(<PaintPalette />);

    const trigger = screen.getByRole("button", { name: "Open paint palette" });
    await user.click(trigger);
    expect(screen.getByText("Tap a paint blob")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByText("Tap a paint blob")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });
});
