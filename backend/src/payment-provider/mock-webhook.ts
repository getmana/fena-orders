export type MockWebhookJobData = {
  eventId: string;
  attemptId: string;
  outcome: 'succeeded' | 'failed';
};

export const MOCK_WEBHOOK_JOB_NAME = 'payment_result';
