import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Gateway } from '../gateways/entities/gateway.entity';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { PaymentAttempt } from '../payments/entities/payment-attempt.entity';
import { Payment } from '../payments/entities/payment.entity';
import { RoutingDecision } from '../payments/entities/routing-decision.entity';
import { RetryPolicy } from '../retry-policies/entities/retry-policy.entity';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  schema: process.env.DB_SCHEMA ?? 'public',
  entities: [Payment, PaymentAttempt, RoutingDecision, Gateway, RetryPolicy, OutboxEvent],
  migrations: ['src/database/migrations/*{.ts,.js}'],
  migrationsTableName: 'payment_orchestrator_migrations',
  synchronize: false,
});
