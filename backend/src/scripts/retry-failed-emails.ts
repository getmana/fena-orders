import 'dotenv/config';
import { Queue } from 'bullmq';
import { validateEnv } from '../config/env.validation';
import { EMAIL_QUEUE } from '../queues/queue-names';

const retryFailedEmails = async (): Promise<void> => {
  const { REDIS_URL } = validateEnv(process.env);
  const queue = new Queue(EMAIL_QUEUE, { connection: { url: REDIS_URL } });
  try {
    const failed = await queue.getFailed();
    for (const job of failed) {
      // Without the reset the job keeps attemptsMade = attempts, so BullMQ
      // gives it a single call before failing it again. queue.retryJobs()
      // has no reset option, hence one retry() per job.
      await job.retry('failed', {
        resetAttemptsMade: true,
        resetAttemptsStarted: true,
      });
    }
    console.log(`Moved ${failed.length} failed email job(s) back to waiting`);
  } finally {
    await queue.close();
  }
};

retryFailedEmails().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
