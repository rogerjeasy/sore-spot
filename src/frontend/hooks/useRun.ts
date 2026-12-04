import { useCallback, useState } from 'react';
import { messageOf } from '../api';

export interface Runner {
  busy: boolean;
  error: string | undefined;
  /** Runs one action. Returns true when it succeeded. */
  run: (action: () => Promise<unknown>) => Promise<boolean>;
  clear: () => void;
}

/** One action at a time, with its failure kept for the screen to show. */
export function useRun(): Runner {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (problem) {
      setError(messageOf(problem));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, error, run, clear: () => setError(undefined) };
}
