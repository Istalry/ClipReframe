import { useEffect } from 'react';

import { useUpdateStore } from '../store/updates';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Follow the update state, and look for a new version at start then once a day if allowed. */
export function useUpdateCheck(): void {
  const connect = useUpdateStore((s) => s.connect);
  const autoCheck = useUpdateStore((s) => s.autoCheck);
  const check = useUpdateStore((s) => s.check);

  useEffect(() => connect(), [connect]);

  useEffect(() => {
    if (!autoCheck) {
      return undefined;
    }
    void check({ manual: false });
    const timer = window.setInterval(() => {
      void check({ manual: false });
    }, DAY_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [autoCheck, check]);
}
