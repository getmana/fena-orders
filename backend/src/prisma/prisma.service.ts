import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import type { Env } from '../config';

const DB_CONNECT_TIMEOUT_MS = 5_000;

// Pins every session to UTC. In a session with another timezone (a server or
// database default), the adapter stores and reads timestamptz values shifted
// by that offset, so expiresAt and other deadlines would be wrong by hours.
const UTC_SESSION_OPTIONS = '-c timezone=UTC';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL', { infer: true }),
        connectionTimeoutMillis: DB_CONNECT_TIMEOUT_MS,
        options: UTC_SESSION_OPTIONS,
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  // Disconnect in the last shutdown phase, not in onModuleDestroy. Nest runs
  // each phase over all modules, deepest first, so PrismaModule's
  // onModuleDestroy could run before the work that still needs the database
  // has stopped. By onApplicationShutdown: BullMQ workers are closed and their
  // running jobs have finished (@nestjs/bullmq, onModuleDestroy), cron jobs
  // are stopped (@nestjs/schedule, beforeApplicationShutdown) and the API's
  // HTTP server is closed.
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
