import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RabbitmqService, RABBITMQ_QUEUES } from '../../rabbitmq/rabbitmq.service';

@Injectable()
export class WebhookWorkerService implements OnModuleInit {
  private readonly logger = new Logger(WebhookWorkerService.name);

  constructor(private readonly rabbitmq: RabbitmqService) {}

  async onModuleInit(): Promise<void> {
    await this.rabbitmq.consume(RABBITMQ_QUEUES.webhookSend, async (message) => {
      const payload = this.rabbitmq.parseJsonMessage<Record<string, unknown>>(message);
      this.logger.log(`Webhook dispatch payload: ${JSON.stringify(payload)}`);
    });
    this.logger.log('Webhook worker consumer started');
  }
}
