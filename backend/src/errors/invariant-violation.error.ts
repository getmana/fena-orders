// A broken invariant: a bug in our code, never a client mistake (e.g. a
// paymentStatus transition the state machine forbids). Not a DomainError, so
// it has no HTTP status: the API's exception filter logs it with its stack and
// answers 500 INTERNAL_ERROR without details.
export class InvariantViolationError extends Error {
  constructor(
    message: string,
    readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = 'InvariantViolationError';
  }
}
