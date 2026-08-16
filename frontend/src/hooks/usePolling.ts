import { useCallback, useEffect, useState } from "react";

interface PollingState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
  /** When the most recent successful fetch completed, for an honest "last updated" display. */
  lastUpdatedAt: Date | null;
}

/**
 * Fetches once on mount, then re-fetches on an interval and on manual reload.
 * `fetcher` is expected to be a stable reference (a module-level function).
 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs = 5000): PollingState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const result = await fetcher();
        if (!cancelled) {
          setData(result);
          setError(null);
          setLastUpdatedAt(new Date());
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    const id = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher, intervalMs, reloadToken]);

  return { data, error, loading, reload, lastUpdatedAt };
}
