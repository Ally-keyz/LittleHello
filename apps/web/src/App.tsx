import { Suspense, lazy, useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { PaintPalette } from "./components/PaintPalette/PaintPalette.js";
import { NotFoundPage } from "./screens/NotFoundPage.js";

// Every screen, including the landing page, is split into its own chunk so
// the initial shell stays small on slow phones.
const LandingPage = lazy(() =>
  import("./screens/LandingPage.js").then((module) => ({ default: module.LandingPage })),
);
const OccasionPage = lazy(() =>
  import("./screens/OccasionPage.js").then((module) => ({ default: module.OccasionPage })),
);
const DedicationPage = lazy(() =>
  import("./screens/DedicationPage.js").then((module) => ({ default: module.DedicationPage })),
);
const RecordPage = lazy(() =>
  import("./screens/RecordPage.js").then((module) => ({ default: module.RecordPage })),
);
const PreviewPage = lazy(() =>
  import("./screens/PreviewPage.js").then((module) => ({ default: module.PreviewPage })),
);
const PlanPage = lazy(() =>
  import("./screens/PlanPage.js").then((module) => ({ default: module.PlanPage })),
);
const SharePage = lazy(() =>
  import("./screens/SharePage.js").then((module) => ({ default: module.SharePage })),
);
const GiftPage = lazy(() =>
  import("./screens/GiftPage.js").then((module) => ({ default: module.GiftPage })),
);
const ManagePage = lazy(() =>
  import("./screens/ManagePage.js").then((module) => ({ default: module.ManagePage })),
);
const GroupCreatePage = lazy(() =>
  import("./screens/GroupCreatePage.js").then((module) => ({ default: module.GroupCreatePage })),
);
const GroupManagePage = lazy(() =>
  import("./screens/GroupManagePage.js").then((module) => ({ default: module.GroupManagePage })),
);
const GroupContributePage = lazy(() =>
  import("./screens/GroupContributePage.js").then((module) => ({
    default: module.GroupContributePage,
  })),
);
const GroupPreviewPage = lazy(() =>
  import("./screens/GroupPreviewPage.js").then((module) => ({
    default: module.GroupPreviewPage,
  })),
);
const DashboardPage = lazy(() =>
  import("./screens/DashboardPage.js").then((module) => ({
    default: module.DashboardPage,
  })),
);

function RouteFallback() {
  return (
    <div
      id="main-content"
      className="flex min-h-dvh items-center justify-center bg-bg px-7 py-10 text-center font-mono text-[0.7rem] font-medium uppercase tracking-[0.12em] text-ink-muted outline-none"
      role="status"
      aria-live="polite"
      tabIndex={-1}
    >
      One moment…
    </div>
  );
}

export function App() {
  const location = useLocation();
  const reduceMotion = useReducedMotion() ?? false;
  const firstRender = useRef(true);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    // Move focus to the new page's main container for keyboard/screen-reader users.
    const timer = window.setTimeout(
      () => document.getElementById("main-content")?.focus({ preventScroll: true }),
      reduceMotion ? 20 : 220,
    );
    return () => window.clearTimeout(timer);
  }, [location.pathname, reduceMotion]);

  return (
    <>
      <a
        className="fixed left-1/2 top-2 z-[1000] -translate-x-1/2 -translate-y-[200%] rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-bg no-underline transition-transform focus-visible:translate-y-0"
        href="#main-content"
      >
        Skip to content
      </a>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.2, ease: "easeOut" }}
        >
          <Suspense fallback={<RouteFallback />}>
            <Routes location={location}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/create" element={<Navigate to="/create/occasion" replace />} />
              <Route path="/create/occasion" element={<OccasionPage />} />
              <Route path="/create/dedication" element={<DedicationPage />} />
              <Route path="/create/record" element={<RecordPage />} />
              <Route path="/create/preview" element={<PreviewPage />} />
              <Route path="/create/plan" element={<PlanPage />} />
              <Route path="/create/share" element={<SharePage />} />
              <Route path="/gift/:giftId" element={<GiftPage />} />
              <Route path="/manage/:token" element={<ManagePage />} />
              <Route path="/group/create" element={<GroupCreatePage />} />
              <Route path="/group/manage/:creatorToken" element={<GroupManagePage />} />
              <Route path="/group/manage/:creatorToken/preview" element={<GroupPreviewPage />} />
              <Route path="/group/invite/:inviteToken" element={<GroupContributePage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </motion.div>
      </AnimatePresence>
      <PaintPalette />
    </>
  );
}
