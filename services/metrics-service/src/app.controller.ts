import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis/redis.constants';

@Controller('ops')
export class AppController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Get('liveness')
  liveness() {
    return { status: 'ok', service: 'metrics-service' };
  }

  @Get('readiness')
  async readiness() {
    try {
      await this.dataSource.query('SELECT 1');
      await this.redis.ping();
      return { status: 'ready', service: 'metrics-service' };
    } catch {
      throw new ServiceUnavailableException('metrics-service is not ready');
    }
  }
}
