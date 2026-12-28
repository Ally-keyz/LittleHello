import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { MotionConfig } from "motion/react";
import "@fontsource-variable/tasa-orbiter/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "./styles/tokens.css";
import { App } from "./App.js";
import { applyStoredPaintTheme } from "./lib/paintPalette.js";
import { DraftProvider } from "./state/DraftProvider.js";

applyStoredPaintTheme();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("LittleHello could not find its #root element.");
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <DraftProvider>
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </DraftProvider>
    </BrowserRouter>
  </StrictMode>,
);
