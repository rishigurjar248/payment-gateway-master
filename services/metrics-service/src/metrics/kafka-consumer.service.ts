import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Consumer, Kafka } from 'kafkajs';
import { KAFKA_CLIENT } from '../kafka/kafka.constants';
import { MetricsService } from './metrics.service';
import { PaymentAttemptEvent } from './metrics.types';

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private readonly consumer: Consumer;
  private running = false;

  constructor(
    @Inject(KAFKA_CLIENT) kafka: Kafka,
    private readonly config: ConfigService,
    private readonly metricsService: MetricsService,
  ) {
    this.consumer = kafka.consumer({
      groupId: this.config.getOrThrow<string>('kafka.consumerGroup'),
    });
  }

  async onModuleInit(): Promise<void> {
    const topic = this.config.getOrThrow<string>('kafka.attemptEventsTopic');
    await this.ensureTopic(topic);
    await this.consumer.connect();
    await this.consumer.subscribe({
      topic,
      fromBeginning: false,
    });
    await this.consumer.run({
      eachMessage: async ({ message }) => {
        try {
          if (!message.value) {
            return;
          }

          const event = JSON.parse(message.value.toString()) as PaymentAttemptEvent;
          await this.metricsService.recordAttempt(event);
        } catch (error) {
          this.logger.error('Failed to process payment attempt event', error);
        }
      },
    });
    this.running = true;
    this.logger.log('Kafka metrics consumer started');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.running) {
      await this.consumer.disconnect();
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  private async ensureTopic(topic: string): Promise<void> {
    const kafka = new Kafka({
      clientId: `${this.config.getOrThrow<string>('kafka.clientId')}-admin`,
      brokers: [this.config.getOrThrow<string>('kafka.broker')],
    });
    const admin = kafka.admin();
    await admin.connect();
    const existingTopics = await admin.listTopics();
    if (!existingTopics.includes(topic)) {
      await admin.createTopics({
        waitForLeaders: true,
        topics: [{ topic, numPartitions: 6, replicationFactor: 1 }],
      });
    }
    await admin.disconnect();
  }
}
