import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CircuitBreakerModule } from '../circuit-breaker/circuit-breaker.module';
import { GatewaysModule } from '../gateways/gateways.module';
import { OutboxModule } from '../outbox/outbox.module';
import { RetryPoliciesModule } from '../retry-policies/retry-policies.module';
import { ScoringModule } from '../scoring/scoring.module';
import { IdempotencyInterceptor } from '../common/interceptors/idempotency.interceptor';
import { PaymentAttempt } from './entities/payment-attempt.entity';
import { Payment } from './entities/payment.entity';
import { RoutingDecision } from './entities/routing-decision.entity';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { RoutingService } from './routing.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, PaymentAttempt, RoutingDecision]),
    GatewaysModule,
    OutboxModule,
    RetryPoliciesModule,
    ScoringModule,
    CircuitBreakerModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, RoutingService, IdempotencyInterceptor],
})
export class PaymentsModule {}
