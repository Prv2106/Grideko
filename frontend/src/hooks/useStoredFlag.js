import { useCallback, useState } from "react";

/** Boolean preference persisted in localStorage ("true"/"false"); unset means `defaultValue`. */
export function useStoredFlag(key, defaultValue) {
  const [value, setValue] = useState(() => {
    const stored = localStorage.getItem(key);
    return stored === null ? defaultValue : stored === "true";
  });
  const update = useCallback((next) => {
    localStorage.setItem(key, String(next));
    setValue(next);
  }, [key]);
  return [value, update];
}
