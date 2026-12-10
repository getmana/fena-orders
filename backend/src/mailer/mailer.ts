export type MailerMessage = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
};

export abstract class Mailer {
  abstract send(message: MailerMessage): Promise<void>;
}
