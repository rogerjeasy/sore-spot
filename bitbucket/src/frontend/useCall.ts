/** One screen's state: what was read, whether a call is running, and what went wrong. */
import { useCallback, useEffect, useState } from 'react';
import { messageOf } from './call';

export function useCall<T>(read: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(true);

  const run = useCallback(async (action: () => Promise<T>) => {
    setBusy(true);
    setError(undefined);
    try {
      setData(await action());
      return true;
    } catch (problem) {
      setError(messageOf(problem));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run(read);
  }, [run, read]);

  return { data, error, busy, run };
}
