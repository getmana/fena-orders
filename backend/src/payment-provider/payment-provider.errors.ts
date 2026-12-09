/** Temporary (timeout, network, 5xx, 429): the same request may be retried. */
export class ProviderUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ProviderUnavailableError';
  }
}

/** Permanent (4xx): retrying the same request can't succeed. */
export class ProviderRejectedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ProviderRejectedError';
  }
}
