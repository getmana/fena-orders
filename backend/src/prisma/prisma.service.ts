import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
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
  implements OnModuleInit, OnModuleDestroy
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

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
