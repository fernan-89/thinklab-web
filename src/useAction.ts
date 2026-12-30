import { useState } from 'react';
import { toError } from './errors';

export interface ActionState {
  /** Runs one action at a time for the reader: the buttons that take `busy` are off until it ends. Says whether it was done. */
  run: (action: () => Promise<unknown>) => Promise<boolean>;
  busy: boolean;
  /** Why the last action failed; gone when the next one starts. */
  error: Error | undefined;
}

/** What the buttons of a screen do. `after` runs when an action ends, also when it was refused: a refusal often means that the screen was behind. */
export function useAction(after?: () => void): ActionState {
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(toError(failure));
      return false;
    } finally {
      setBusy(false);
      after?.();
    }
  }

  return { run, busy, error };
}
