import type { Job } from 'bullmq';

// BullMQ's own default when a job has no `attempts` option.
const BULLMQ_DEFAULT_ATTEMPTS = 1;

// attemptsMade counts earlier failed calls only (BullMQ increments it after
// moving the job), so the call running now is attemptsMade + 1.
export const callCount = (job: Job): { call: number; maxCalls: number } => ({
  call: job.attemptsMade + 1,
  maxCalls: job.opts.attempts ?? BULLMQ_DEFAULT_ATTEMPTS,
});

/** The same rule BullMQ uses to decide no retry is left after this call fails. */
export const isLastCall = (job: Job): boolean => {
  const { call, maxCalls } = callCount(job);
  return call >= maxCalls;
};

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
