'use client';

import { useNow } from '@/hooks/use-clock';
import { formatTimeLeft } from '@/lib/dates';

const TICK_MS = 1000;

/**
 * "Pay within 9:41", from the client clock, so approximate: the server decides.
 * Ticks on its own, so only this line re-renders every second. Deliberately
 * not a live region: it would be announced every second.
 */
export const Countdown = ({ expiresAt }: { expiresAt: string }) => {
  const now = useNow(TICK_MS);
  return <p>Pay within {formatTimeLeft(Date.parse(expiresAt) - now)}</p>;
};
