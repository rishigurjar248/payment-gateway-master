import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EntityManager } from 'typeorm';
import { PaymentStatus } from '../payments/entities/payment.entity';
import { RoutingAttemptResult } from '../payments/payments.types';
import { RABBITMQ_ROUTING_KEYS } from '../rabbitmq/rabbitmq.service';
import { OutboxEvent } from './entities/outbox-event.entity';

export enum OutboxEventType {
  PAYMENT_COMPLETED = 'PAYMENT_COMPLETED',
  VERIFICATION_NEEDED = 'VERIFICATION_NEEDED',
  PAYMENT_VERIFIED = 'PAYMENT_VERIFIED',
}

interface CreateOutboxEventArgs {
  aggregateType: string;
  aggregateId: string;
  eventType: OutboxEventType;
  payload: Record<string, unknown>;
  destinationExchange: string;
  routingKey: string;
}

@Injectable()
export class OutboxService {
  constructor(private readonly config: ConfigService) {}

  create(manager: EntityManager, args: CreateOutboxEventArgs): Promise<OutboxEvent> {
    return manager.save(
      manager.create(OutboxEvent, {
        aggregateType: args.aggregateType,
        aggregateId: args.aggregateId,
        eventType: args.eventType,
        payload: args.payload,
        destinationExchange: args.destinationExchange,
        routingKey: args.routingKey,
      }),
    );
  }

  createForPaymentResult(
    manager: EntityManager,
    args: {
      paymentId: string;
      status: PaymentStatus;
      finalGateway: string | null;
      merchantId: string;
      customerId: string;
      totalAttempts: number;
      totalLatencyMs: number;
      attempts: RoutingAttemptResult[];
    },
  ): Promise<OutboxEvent> {
    if (args.status === PaymentStatus.PENDING_VERIFICATION) {
      const lastAttempt = args.attempts[args.attempts.length - 1];
      return this.create(manager, {
        aggregateType: 'payment',
        aggregateId: args.paymentId,
        eventType: OutboxEventType.VERIFICATION_NEEDED,
        payload: {
          paymentId: args.paymentId,
          gatewayName: args.finalGateway,
          gatewayTxnId: lastAttempt?.gatewayTxnId ?? null,
        },
        destinationExchange: this.config.getOrThrow<string>('rabbitmq.verificationExchange'),
        routingKey: RABBITMQ_ROUTING_KEYS.paymentVerify,
      });
    }

    return this.create(manager, {
      aggregateType: 'payment',
      aggregateId: args.paymentId,
      eventType: OutboxEventType.PAYMENT_COMPLETED,
      payload: {
        paymentId: args.paymentId,
        status: args.status,
        finalGateway: args.finalGateway,
        merchantId: args.merchantId,
        customerId: args.customerId,
        totalAttempts: args.totalAttempts,
        totalLatencyMs: args.totalLatencyMs,
      },
      destinationExchange: this.config.getOrThrow<string>('rabbitmq.webhookExchange'),
      routingKey: RABBITMQ_ROUTING_KEYS.webhookSend,
    });
  }

  createPaymentVerified(
    manager: EntityManager,
    args: {
      paymentId: string;
      status: PaymentStatus.SUCCESS | PaymentStatus.FAILED;
      finalGateway: string | null;
      gatewayTxnId: string | null;
    },
  ): Promise<OutboxEvent> {
    return this.create(manager, {
      aggregateType: 'payment',
      aggregateId: args.paymentId,
      eventType: OutboxEventType.PAYMENT_VERIFIED,
      payload: {
        paymentId: args.paymentId,
        status: args.status,
        finalGateway: args.finalGateway,
        gatewayTxnId: args.gatewayTxnId,
        verifiedAt: new Date().toISOString(),
      },
      destinationExchange: this.config.getOrThrow<string>('rabbitmq.webhookExchange'),
      routingKey: RABBITMQ_ROUTING_KEYS.webhookSend,
    });
  }
}
