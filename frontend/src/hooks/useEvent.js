import { useCallback, useRef } from "react";

/**
 * Stable function identity that always calls the latest handler, so memoized
 * children (PagePanel, LibraryCard) do not re-render when App re-renders.
 */
export function useEvent(handler) {
  const ref = useRef(handler);
  ref.current = handler;
  return useCallback((...args) => ref.current(...args), []);
}
