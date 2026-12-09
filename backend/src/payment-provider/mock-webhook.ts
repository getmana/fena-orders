// Body the mock POSTs to PAYMENT_WEBHOOK_URL: the API's webhook schema. Kept
// here, not imported from orders/: payment-provider/ never depends on orders/.
export type MockWebhookJobData = {
  eventId: string;
  attemptId: string;
  outcome: 'succeeded' | 'failed';
};

export const MOCK_WEBHOOK_JOB_NAME = 'payment_result';
