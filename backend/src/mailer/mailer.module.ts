import { Module } from '@nestjs/common';
import { Mailer } from './mailer';
import { MockMailer } from './mock-mailer';

// Imported only by WorkerModule: the API never sends email.
@Module({
  providers: [{ provide: Mailer, useClass: MockMailer }],
  exports: [Mailer],
})
export class MailerModule {}
