import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';
import { OutboxEvent, OutboxStatus } from './entities/outbox-event.entity';

@Injectable()
export class OutboxWorkerService {
  private readonly logger = new Logger(OutboxWorkerService.name);
  private running = false;

  constructor(
    @InjectRepository(OutboxEvent)
    private readonly outboxRepository: Repository<OutboxEvent>,
    private readonly rabbitmq: RabbitmqService,
  ) {}

  @Cron('*/5 * * * * *')
  async publishPending(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      const events = await this.outboxRepository
        .createQueryBuilder('event')
        .where('event.status = :status', { status: OutboxStatus.PENDING })
        .andWhere('event.attempts < :maxAttempts', { maxAttempts: 3 })
        .andWhere('(event.next_attempt_at IS NULL OR event.next_attempt_at <= NOW())')
        .orderBy('event.created_at', 'ASC')
        .limit(20)
        .getMany();

      for (const event of events) {
        await this.publishEvent(event);
      }
    } finally {
      this.running = false;
    }
  }

  private async publishEvent(event: OutboxEvent): Promise<void> {
    try {
      await this.rabbitmq.publish(event.destinationExchange, event.routingKey, event.payload);
      await this.outboxRepository.update(event.id, {
        status: OutboxStatus.PUBLISHED,
        attempts: event.attempts + 1,
        publishedAt: new Date(),
      });
    } catch (error) {
      this.logger.error(`Failed to publish outbox event ${event.id}`, error);
      const attempts = event.attempts + 1;
      await this.outboxRepository.update(event.id, {
        attempts,
        status: attempts >= 3 ? OutboxStatus.FAILED : OutboxStatus.PENDING,
        nextAttemptAt: attempts >= 3 ? null : new Date(Date.now() + Math.pow(2, attempts) * 5000),
      });
    }
  }
}
