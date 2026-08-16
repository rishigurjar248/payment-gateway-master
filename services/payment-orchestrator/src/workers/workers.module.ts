import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GatewaysModule } from '../gateways/gateways.module';
import { OutboxModule } from '../outbox/outbox.module';
import { PaymentAttempt } from '../payments/entities/payment-attempt.entity';
import { Payment } from '../payments/entities/payment.entity';
import { PaymentVerifierWorkerService } from './payment-verifier/payment-verifier.service';
import { WebhookWorkerService } from './webhook/webhook.service';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, PaymentAttempt]), GatewaysModule, OutboxModule],
  providers: [PaymentVerifierWorkerService, WebhookWorkerService],
})
export class WorkersModule {}
