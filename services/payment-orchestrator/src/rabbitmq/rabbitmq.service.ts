import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChannelModel, ConfirmChannel, ConsumeMessage } from 'amqplib';
import { RABBITMQ_CONNECTION } from './rabbitmq.constants';

export const RABBITMQ_QUEUES = {
  outboxPublish: 'outbox.publish',
  paymentVerify: 'payment.verify',
  paymentVerifyDelay: 'payment.verify.delay',
  webhookSend: 'webhook.send',
  outboxDead: 'outbox.dead',
  verificationDead: 'verification.dead',
  webhookDead: 'webhook.dead',
} as const;

export const RABBITMQ_ROUTING_KEYS = {
  outboxPublish: 'outbox.publish',
  paymentVerify: 'payment.verify',
  paymentVerifyDelay: 'payment.verify.delay',
  webhookSend: 'webhook.send',
  outboxDead: 'outbox.dead',
  verificationDead: 'verification.dead',
  webhookDead: 'webhook.dead',
} as const;

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitmqService.name);
  private channel?: ConfirmChannel;

  constructor(
    @Inject(RABBITMQ_CONNECTION) private readonly connection: ChannelModel,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const channel = await this.connection.createConfirmChannel();
    await channel.prefetch(10);
    this.channel = channel;
    await this.assertTopology();
    this.logger.log('RabbitMQ topology ready');
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close();
    await this.connection.close();
  }

  async publish(exchange: string, routingKey: string, payload: unknown, options: { expiration?: string } = {}): Promise<void> {
    const channel = this.getChannel();
    channel.publish(exchange, routingKey, Buffer.from(JSON.stringify(payload)), {
      contentType: 'application/json',
      deliveryMode: 2,
      ...options,
    });
    await channel.waitForConfirms();
  }

  async consume(queue: string, handler: (message: ConsumeMessage) => Promise<void>): Promise<void> {
    const channel = this.getChannel();
    await channel.consume(queue, async (message) => {
      if (!message) {
        return;
      }

      try {
        await handler(message);
        channel.ack(message);
      } catch (error) {
        this.logger.error(`RabbitMQ handler failed for queue ${queue}`, error);
        channel.nack(message, false, false);
      }
    });
  }

  parseJsonMessage<T>(message: ConsumeMessage): T {
    return JSON.parse(message.content.toString()) as T;
  }

  private async assertTopology(): Promise<void> {
    const channel = this.getChannel();
    const outboxExchange = this.config.getOrThrow<string>('rabbitmq.outboxExchange');
    const verificationExchange = this.config.getOrThrow<string>('rabbitmq.verificationExchange');
    const webhookExchange = this.config.getOrThrow<string>('rabbitmq.webhookExchange');

    await channel.assertExchange(outboxExchange, 'direct', { durable: true });
    await channel.assertExchange(`${outboxExchange}.dlx`, 'direct', { durable: true });
    await channel.assertExchange(verificationExchange, 'direct', { durable: true });
    await channel.assertExchange(`${verificationExchange}.dlx`, 'direct', { durable: true });
    await channel.assertExchange(webhookExchange, 'direct', { durable: true });
    await channel.assertExchange(`${webhookExchange}.dlx`, 'direct', { durable: true });

    await channel.assertQueue(RABBITMQ_QUEUES.outboxPublish, {
      durable: true,
      arguments: { 'x-dead-letter-exchange': `${outboxExchange}.dlx`, 'x-dead-letter-routing-key': RABBITMQ_ROUTING_KEYS.outboxDead },
    });
    await channel.assertQueue(RABBITMQ_QUEUES.outboxDead, { durable: true });
    await channel.bindQueue(RABBITMQ_QUEUES.outboxPublish, outboxExchange, RABBITMQ_ROUTING_KEYS.outboxPublish);
    await channel.bindQueue(RABBITMQ_QUEUES.outboxDead, `${outboxExchange}.dlx`, RABBITMQ_ROUTING_KEYS.outboxDead);

    await channel.assertQueue(RABBITMQ_QUEUES.paymentVerify, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': `${verificationExchange}.dlx`,
        'x-dead-letter-routing-key': RABBITMQ_ROUTING_KEYS.verificationDead,
      },
    });
    await channel.assertQueue(RABBITMQ_QUEUES.paymentVerifyDelay, {
      durable: true,
      arguments: {
        'x-message-ttl': 30000,
        'x-dead-letter-exchange': verificationExchange,
        'x-dead-letter-routing-key': RABBITMQ_ROUTING_KEYS.paymentVerify,
      },
    });
    await channel.assertQueue(RABBITMQ_QUEUES.verificationDead, { durable: true });
    await channel.bindQueue(RABBITMQ_QUEUES.paymentVerify, verificationExchange, RABBITMQ_ROUTING_KEYS.paymentVerify);
    await channel.bindQueue(RABBITMQ_QUEUES.paymentVerifyDelay, verificationExchange, RABBITMQ_ROUTING_KEYS.paymentVerifyDelay);
    await channel.bindQueue(RABBITMQ_QUEUES.verificationDead, `${verificationExchange}.dlx`, RABBITMQ_ROUTING_KEYS.verificationDead);

    await channel.assertQueue(RABBITMQ_QUEUES.webhookSend, {
      durable: true,
      arguments: { 'x-dead-letter-exchange': `${webhookExchange}.dlx`, 'x-dead-letter-routing-key': RABBITMQ_ROUTING_KEYS.webhookDead },
    });
    await channel.assertQueue(RABBITMQ_QUEUES.webhookDead, { durable: true });
    await channel.bindQueue(RABBITMQ_QUEUES.webhookSend, webhookExchange, RABBITMQ_ROUTING_KEYS.webhookSend);
    await channel.bindQueue(RABBITMQ_QUEUES.webhookDead, `${webhookExchange}.dlx`, RABBITMQ_ROUTING_KEYS.webhookDead);
  }

  private getChannel(): ConfirmChannel {
    if (!this.channel) {
      throw new Error('RabbitMQ channel is not initialized');
    }

    return this.channel;
  }
}
