import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '../api';

export interface Loaded<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  /** Reads again, keeping what is on screen until the new answer arrives. */
  reload: () => Promise<void>;
  /** Puts a fresher answer on screen, when a call already returned one. */
  setData: (data: T) => void;
}

/** Loads something when the screen opens, and whenever `key` changes. */
export function useLoad<T>(load: () => Promise<T>, key = ''): Loaded<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const latest = useRef(load);
  latest.current = load;

  const reload = useCallback(async () => {
    try {
      setData(await latest.current());
      setError(undefined);
    } catch (problem) {
      setError(messageOf(problem));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload, key]);

  return { data, error, loading, reload, setData };
}
