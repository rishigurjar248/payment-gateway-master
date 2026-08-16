import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Admin, Kafka, Producer } from 'kafkajs';
import { KAFKA_CLIENT } from './kafka.constants';
import { PaymentAttemptEvent, PaymentCompletedEvent } from './kafka-events';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private readonly producer: Producer;
  private readonly admin: Admin;
  private connected = false;

  constructor(
    @Inject(KAFKA_CLIENT) kafka: Kafka,
    private readonly config: ConfigService,
  ) {
    this.producer = kafka.producer();
    this.admin = kafka.admin();
  }

  async onModuleInit(): Promise<void> {
    await this.admin.connect();
    const existingTopics = await this.admin.listTopics();
    const topics = [
      { topic: this.config.getOrThrow<string>('kafka.attemptEventsTopic'), numPartitions: 6, replicationFactor: 1 },
      { topic: this.config.getOrThrow<string>('kafka.completedTopic'), numPartitions: 3, replicationFactor: 1 },
    ].filter((topic) => !existingTopics.includes(topic.topic));
    if (topics.length > 0) {
      await this.admin.createTopics({ waitForLeaders: true, topics });
    }
    await this.admin.disconnect();
    await this.producer.connect();
    this.connected = true;
    this.logger.log('Kafka producer connected');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
    }
  }

  publishAttemptEvent(payload: PaymentAttemptEvent): Promise<void> {
    return this.send(this.config.getOrThrow<string>('kafka.attemptEventsTopic'), payload.payment_id, payload);
  }

  publishCompletedEvent(payload: PaymentCompletedEvent): Promise<void> {
    return this.send(this.config.getOrThrow<string>('kafka.completedTopic'), payload.payment_id, payload);
  }

  private async send(topic: string, key: string, payload: PaymentAttemptEvent | PaymentCompletedEvent): Promise<void> {
    await this.producer.send({
      topic,
      messages: [
        {
          key,
          value: JSON.stringify(payload),
        },
      ],
    });
  }
}
