/**
 * Which installation this invocation runs for. Forge may reuse a warm runtime for the next
 * invocation, and nothing promises that one is for the same site: anything a module keeps
 * between invocations is kept per installation, never in a plain variable.
 */
import { getAppContext } from '@forge/api';

/** The installation's id, or undefined where the platform does not say (then nothing is kept). */
export function installationId(): string | undefined {
  try {
    return getAppContext().installationAri.installationId || undefined;
  } catch {
    return undefined;
  }
}

/** A value kept between invocations of one installation, and only of that one. */
export interface PerInstallation<T> {
  get(): T | undefined;
  set(value: T): void;
  clear(): void;
}

export function perInstallation<T>(): PerInstallation<T> {
  const values = new Map<string, T>();
  return {
    get: () => {
      const id = installationId();
      return id === undefined ? undefined : values.get(id);
    },
    set: (value) => {
      const id = installationId();
      if (id !== undefined) values.set(id, value);
    },
    clear: () => {
      const id = installationId();
      if (id !== undefined) values.delete(id);
    },
  };
}
