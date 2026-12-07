import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch (error) {
      // Prisma messages span several lines; keep the log to one.
      const reason = (error instanceof Error ? error.message : String(error))
        .replace(/\s+/g, ' ')
        .trim();
      this.logger.warn(`Database unreachable: ${reason}`);
      throw new ServiceUnavailableException();
    }
  }
}
