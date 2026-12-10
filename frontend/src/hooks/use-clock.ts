'use client';

import { useEffect, useState } from 'react';

/**
 * The current time, updated every `intervalMs`. For display only (a countdown):
 * it never drives fetching, which TanStack Query's refetchInterval does.
 */
export const useNow = (intervalMs: number): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
};

/**
 * Whether `expiresAt` has passed by the client clock. One timer until the
 * deadline re-renders the caller at that moment: when the caller owns the order
 * query, that re-render also re-evaluates its refetchInterval (useQuery passes
 * the options to its observer on every render), which starts polling.
 */
export const useDeadlinePassed = (expiresAt: string | undefined): boolean => {
  const [checkedAt, setCheckedAt] = useState(() => Date.now());
  const deadline = expiresAt === undefined ? undefined : Date.parse(expiresAt);

  useEffect(() => {
    if (deadline === undefined) return;
    const timer = setTimeout(
      () => setCheckedAt(Date.now()),
      Math.max(deadline - Date.now(), 0),
    );
    return () => clearTimeout(timer);
  }, [deadline]);

  return deadline !== undefined && deadline <= checkedAt;
};
