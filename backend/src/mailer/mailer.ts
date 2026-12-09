export type MailerMessage = {
  to: string;
  subject: string;
  /** Plain text body. */
  text: string;
  /** Stable per logical email: the provider treats a repeat as the same send. */
  idempotencyKey: string;
};

// Abstract class rather than an interface so it is also the DI token.
// Throws MailerUnavailableError (temporary) or MailerRejectedError
// (permanent), from mailer.errors.ts.
export abstract class Mailer {
  abstract send(message: MailerMessage): Promise<void>;
}
