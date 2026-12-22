import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { SkipThrottle } from '@nestjs/throttler';
import type { Connection } from 'mongoose';

@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly db: Connection) {}

  @Get()
  async check() {
    try {
      await this.db.db!.command({ ping: 1 }, { timeoutMS: 3_000 });
    } catch {
      throw new ServiceUnavailableException('Database not reachable');
    }
    return { status: 'ok' };
  }
}
