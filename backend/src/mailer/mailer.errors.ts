/** Temporary (timeout, network, 5xx, 429): the same email may be retried. */
export class MailerUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'MailerUnavailableError';
  }
}

/** Permanent (4xx, e.g. invalid address): retrying the same email can't succeed. */
export class MailerRejectedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'MailerRejectedError';
  }
}
