import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { MetricsService } from './metrics.service';

@Injectable()
export class PgFlushWorkerService {
  private readonly logger = new Logger(PgFlushWorkerService.name);
  private running = false;

  constructor(private readonly metricsService: MetricsService) {}

  @Cron('0 * * * * *')
  async flush(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      await this.metricsService.flushToPostgres();
    } catch (error) {
      this.logger.error('Failed to flush gateway metrics to Postgres', error);
    } finally {
      this.running = false;
    }
  }
}
