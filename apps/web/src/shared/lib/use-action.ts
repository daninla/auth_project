import { useCallback, useRef, useState } from 'react';

const IDLE = { pending: false, succeeded: false, error: null as unknown };

/** Pending and error state around an `await`ed service call. `reset` also ignores a running one. */
export function useAction() {
  const [state, setState] = useState(IDLE);
  const latest = useRef(0);
  const run = useCallback(async (action: () => Promise<void>) => {
    const id = ++latest.current;
    setState({ ...IDLE, pending: true });
    try {
      await action();
      if (id === latest.current) setState({ ...IDLE, succeeded: true });
    } catch (error) {
      if (id === latest.current) setState({ ...IDLE, error });
    }
  }, []);
  const reset = useCallback(() => {
    latest.current += 1;
    setState(IDLE);
  }, []);
  return { ...state, run, reset };
}
