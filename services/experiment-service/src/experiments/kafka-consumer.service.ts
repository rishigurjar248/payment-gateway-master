import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Consumer, Kafka } from 'kafkajs';
import { Repository } from 'typeorm';
import { BanditService } from '../bandit/bandit.service';
import { KAFKA_CLIENT } from '../kafka/kafka.constants';
import { ExperimentOutcome } from './entities/experiment-outcome.entity';

interface PaymentAttemptEvent {
  gateway_name: string;
  payment_method: string;
  status: 'SUCCESS' | 'FAILED' | 'TIMEOUT';
}

interface PaymentCompletedEvent {
  payment_id: string;
  merchant_id: string;
  customer_id: string;
  final_status: string;
  final_gateway: string | null;
  total_attempts: number;
  total_latency_ms: number;
  experiment_id: string | null;
  variant: string | null;
}

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private readonly consumer: Consumer;
  private running = false;

  constructor(
    @Inject(KAFKA_CLIENT) kafka: Kafka,
    private readonly config: ConfigService,
    private readonly banditService: BanditService,
    @InjectRepository(ExperimentOutcome)
    private readonly outcomeRepository: Repository<ExperimentOutcome>,
  ) {
    this.consumer = kafka.consumer({ groupId: this.config.getOrThrow<string>('kafka.consumerGroup') });
  }

  async onModuleInit(): Promise<void> {
    await this.ensureTopics();
    await this.consumer.connect();
    await this.consumer.subscribe({ topic: this.config.getOrThrow<string>('kafka.attemptEventsTopic'), fromBeginning: false });
    await this.consumer.subscribe({ topic: this.config.getOrThrow<string>('kafka.completedTopic'), fromBeginning: false });
    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        try {
          if (!message.value) {
            return;
          }
          const payload = JSON.parse(message.value.toString());
          if (topic === this.config.getOrThrow<string>('kafka.attemptEventsTopic')) {
            await this.handleAttempt(payload as PaymentAttemptEvent);
          } else {
            await this.handleCompleted(payload as PaymentCompletedEvent);
          }
        } catch (error) {
          this.logger.error('Failed to process experiment Kafka message', error);
        }
      },
    });
    this.running = true;
    this.logger.log('Experiment Kafka consumer started');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.running) {
      await this.consumer.disconnect();
    }
  }

  private async handleAttempt(event: PaymentAttemptEvent): Promise<void> {
    await this.banditService.updateBanditState(event.payment_method, event.gateway_name, event.status === 'SUCCESS');
  }

  private async handleCompleted(event: PaymentCompletedEvent): Promise<void> {
    if (!event.experiment_id || !event.variant) {
      return;
    }

    await this.outcomeRepository.upsert(
      {
        experimentId: event.experiment_id,
        paymentId: event.payment_id,
        merchantId: event.merchant_id,
        customerId: event.customer_id,
        variant: event.variant,
        finalStatus: event.final_status,
        finalGateway: event.final_gateway,
        totalAttempts: event.total_attempts,
        totalLatencyMs: event.total_latency_ms,
      },
      ['experimentId', 'paymentId'],
    );
  }

  private async ensureTopics(): Promise<void> {
    const kafka = new Kafka({
      clientId: `${this.config.getOrThrow<string>('kafka.clientId')}-admin`,
      brokers: [this.config.getOrThrow<string>('kafka.broker')],
    });
    const admin = kafka.admin();
    await admin.connect();
    const existingTopics = await admin.listTopics();
    const topics = [
      { topic: this.config.getOrThrow<string>('kafka.attemptEventsTopic'), numPartitions: 6, replicationFactor: 1 },
      { topic: this.config.getOrThrow<string>('kafka.completedTopic'), numPartitions: 3, replicationFactor: 1 },
    ].filter((topic) => !existingTopics.includes(topic.topic));
    if (topics.length > 0) {
      await admin.createTopics({ waitForLeaders: true, topics });
    }
    await admin.disconnect();
  }
}
