import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { KafkaProducerService } from '../kafka/kafka-producer.service';
import { OutboxService } from '../outbox/outbox.service';
import { PaymentAttempt } from './entities/payment-attempt.entity';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { RoutingDecision } from './entities/routing-decision.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentResponseDto } from './dto/payment-response.dto';
import { PaymentContext } from './payments.types';
import { RoutingService } from './routing.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly routingService: RoutingService,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly outboxService: OutboxService,
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(PaymentAttempt)
    private readonly attemptRepository: Repository<PaymentAttempt>,
    @InjectRepository(RoutingDecision)
    private readonly routingDecisionRepository: Repository<RoutingDecision>,
  ) {}

  async createPayment(dto: CreatePaymentDto): Promise<PaymentResponseDto> {
    const paymentId = uuidv4();
    const context = this.buildContext(paymentId, dto);
    const assignment = await this.getExperimentAssignment(dto.customerId, dto.paymentMethod);
    context.experimentId = assignment.experimentId;
    context.variant = assignment.variant;
    context.treatmentConfig = assignment.treatmentConfig;
    if (context.experimentId) {
      this.logger.log(`Payment ${paymentId} assigned to experiment ${context.experimentId} variant=${context.variant}`);
    }
    const routingResult = await this.routingService.route(context);
    const totalLatencyMs = routingResult.attempts.reduce((sum, attempt) => sum + attempt.latencyMs, 0);

    await this.dataSource.transaction(async (manager) => {
      const payment = manager.create(Payment, {
        id: paymentId,
        merchantId: dto.merchantId,
        customerId: dto.customerId,
        amountMinor: dto.amountMinor,
        paymentMethod: dto.paymentMethod,
        instrument: dto.instrument,
        status: routingResult.status,
        finalGateway: routingResult.gateway,
        experimentId: context.experimentId,
        variant: context.variant,
      });
      await manager.save(payment);

      const attempts = routingResult.attempts.map((attempt) =>
        manager.create(PaymentAttempt, {
          paymentId,
          gatewayName: attempt.gatewayName,
          attemptNumber: attempt.attemptNumber,
          status: attempt.status,
          errorCode: attempt.errorCode ?? null,
          errorType: attempt.errorType ?? null,
          latencyMs: attempt.latencyMs,
          requestPayload: attempt.requestPayload ?? null,
          responsePayload: attempt.responsePayload ?? null,
        }),
      );
      if (attempts.length > 0) {
        await manager.save(PaymentAttempt, attempts);
      }

      const scores = Object.fromEntries(
        routingResult.scoredGateways.map((scored) => [
          scored.gateway.name,
          {
            score: scored.score,
            factors: scored.factors,
          },
        ]),
      );
      await manager.save(
        manager.create(RoutingDecision, {
          paymentId,
          rankedGateways: routingResult.scoredGateways.map((scored) => scored.gateway.name),
          selectedGateway: routingResult.gateway,
          scores,
          reason: routingResult.routingReason,
          experimentId: context.experimentId,
          variant: context.variant,
        }),
      );

      await this.outboxService.createForPaymentResult(manager, {
        paymentId,
        status: routingResult.status,
        finalGateway: routingResult.gateway,
        merchantId: dto.merchantId,
        customerId: dto.customerId,
        totalAttempts: routingResult.attempts.length,
        totalLatencyMs,
        attempts: routingResult.attempts,
      });
    });

    this.kafkaProducer
      .publishCompletedEvent({
        event_id: uuidv4(),
        payment_id: paymentId,
        merchant_id: dto.merchantId,
        customer_id: dto.customerId,
        final_status: routingResult.status,
        final_gateway: routingResult.gateway,
        total_attempts: routingResult.attempts.length,
        total_latency_ms: totalLatencyMs,
        experiment_id: context.experimentId,
        variant: context.variant,
        timestamp: new Date().toISOString(),
      })
      .catch((error) => {
        this.logger.error('Failed to publish payment completed event', error);
      });

    this.logger.log(`Payment ${paymentId} completed with status=${routingResult.status} gateway=${routingResult.gateway ?? 'none'}`);
    return {
      paymentId,
      status: routingResult.status,
      finalGateway: routingResult.gateway,
      totalAttempts: routingResult.attempts.length,
      totalLatencyMs,
      message: this.messageForStatus(routingResult.status),
    };
  }

  async getPayment(id: string): Promise<Payment> {
    const payment = await this.paymentRepository.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException(`Payment ${id} not found`);
    }

    return payment;
  }

  getAttempts(paymentId: string): Promise<PaymentAttempt[]> {
    return this.attemptRepository.find({ where: { paymentId }, order: { attemptNumber: 'ASC' } });
  }

  async getRoutingDecision(paymentId: string): Promise<RoutingDecision> {
    const decision = await this.routingDecisionRepository.findOne({ where: { paymentId } });
    if (!decision) {
      throw new NotFoundException(`Routing decision for payment ${paymentId} not found`);
    }

    return decision;
  }

  async getVerificationStatus(paymentId: string): Promise<{ paymentId: string; status: PaymentStatus; verifiedAt: Date | null }> {
    const payment = await this.getPayment(paymentId);
    return {
      paymentId: payment.id,
      status: payment.status,
      verifiedAt: payment.verifiedAt ?? null,
    };
  }

  private buildContext(paymentId: string, dto: CreatePaymentDto): PaymentContext {
    return {
      paymentId,
      merchantId: dto.merchantId,
      customerId: dto.customerId,
      paymentMethod: dto.paymentMethod,
      amountMinor: dto.amountMinor,
      instrument: dto.instrument,
      bank: this.extractBank(dto.instrument),
      experimentId: null,
      variant: null,
      treatmentConfig: null,
      banditUsed: false,
    };
  }

  private async getExperimentAssignment(
    customerId: string,
    method: string,
  ): Promise<{ experimentId: string | null; variant: string | null; treatmentConfig: Record<string, unknown> | null }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.getOrThrow<number>('experimentService.timeoutMs'));

    try {
      const baseUrl = this.config.getOrThrow<string>('experimentService.url');
      const url = new URL('/experiments/assign', baseUrl);
      url.searchParams.set('customerId', customerId);
      url.searchParams.set('method', method);

      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        return { experimentId: null, variant: null, treatmentConfig: null };
      }

      const body = (await response.json()) as {
        experimentId?: string | null;
        variant?: string | null;
        treatmentConfig?: Record<string, unknown> | null;
      };
      return {
        experimentId: body.experimentId ?? null,
        variant: body.variant ?? null,
        treatmentConfig: body.treatmentConfig ?? null,
      };
    } catch {
      return { experimentId: null, variant: null, treatmentConfig: null };
    } finally {
      clearTimeout(timeout);
    }
  }

  private extractBank(instrument: Record<string, unknown>): string | null {
    const bank = instrument.bank;
    return typeof bank === 'string' && bank.trim().length > 0 ? bank.trim().toUpperCase() : null;
  }

  private messageForStatus(status: PaymentStatus): string {
    if (status === PaymentStatus.SUCCESS) {
      return 'Payment processed successfully';
    }

    if (status === PaymentStatus.PENDING_VERIFICATION) {
      return 'Payment is pending gateway verification';
    }

    return 'Payment failed';
  }
}
