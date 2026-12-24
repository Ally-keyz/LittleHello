import { useContext } from "react";
import { DraftContext, type DraftContextValue } from "./draftContext.js";

export function useDraft(): DraftContextValue {
  const value = useContext(DraftContext);
  if (!value) {
    throw new Error("useDraft must be used inside <DraftProvider>.");
  }
  return value;
}
