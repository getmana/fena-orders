import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';

// Shared domain module, imported by both ApiModule and WorkerModule.
@Module({
  imports: [PrismaModule],
  exports: [PrismaModule],
})
export class OrdersModule {}
