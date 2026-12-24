import { render } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { MemoryRouter } from "react-router";
import { App } from "../App.js";
import { DraftProvider } from "../state/DraftProvider.js";

/** Render the whole app at a route inside a memory router. */
export function renderApp(initialEntries: string[] = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <DraftProvider>
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </DraftProvider>
    </MemoryRouter>,
  );
}
