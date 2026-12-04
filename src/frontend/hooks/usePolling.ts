import { useEffect, useRef } from 'react';

/** Calls `tick` every few seconds while `active`, as a screen does while a job runs. */
export function usePolling(tick: () => unknown, active: boolean, everyMs = 3000): void {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => void latest.current(), everyMs);
    return () => clearInterval(timer);
  }, [active, everyMs]);
}
