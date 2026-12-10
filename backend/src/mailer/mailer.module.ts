import { Module } from '@nestjs/common';
import { Mailer } from './mailer';
import { MockMailer } from './mock-mailer';

@Module({
  providers: [{ provide: Mailer, useClass: MockMailer }],
  exports: [Mailer],
})
export class MailerModule {}
