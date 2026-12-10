'use client';

import { useNow } from '@/hooks/use-clock';
import { formatTimeLeft } from '@/lib/dates';

const TICK_MS = 1000;

/** Ticks on its own, so only this line re-renders every second. */
export const Countdown = ({ expiresAt }: { expiresAt: string }) => {
  const now = useNow(TICK_MS);
  return <p>Pay within {formatTimeLeft(Date.parse(expiresAt) - now)}</p>;
};
