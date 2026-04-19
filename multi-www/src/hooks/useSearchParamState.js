import { useSearchParams } from "react-router-dom";
import { useCallback } from "react";

/**
 * Syncs a single filter value with a URL search param.
 * - When the value equals defaultValue, the param is removed (clean URLs).
 * - Uses replace:true to avoid polluting browser history.
 *
 * Returns always a string; parse numbers at call site with Number(value).
 */
export function useSearchParamState(key, defaultValue) {
  const [params, setParams] = useSearchParams();

  const raw = params.get(key);
  const value = raw !== null ? raw : String(defaultValue);

  const setValue = useCallback(
    (next) => {
      setParams(
        (prev) => {
          const updated = new URLSearchParams(prev);
          const normalized = String(next);
          if (normalized === String(defaultValue)) {
            updated.delete(key);
          } else {
            updated.set(key, normalized);
          }
          return updated;
        },
        { replace: true }
      );
    },
    [key, defaultValue, setParams]
  );

  return [value, setValue];
}
