import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CircuitBreakerService } from '../circuit-breaker/circuit-breaker.service';
import { classifyError } from '../common/utils/retry-classifier';
import { GatewayFailureError, GatewayTimeoutError } from '../gateways/gateway-errors';
import { GatewaySimulatorService } from '../gateways/gateway-simulator.service';
import { KafkaProducerService } from '../kafka/kafka-producer.service';
import { RetryPolicyService } from '../retry-policies/retry-policy.service';
import { ScoringService } from '../scoring/scoring.service';
import { AttemptStatus, ErrorType } from './entities/payment-attempt.entity';
import { PaymentStatus } from './entities/payment.entity';
import { PaymentContext, RoutingAttemptResult, RoutingResult } from './payments.types';

@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);

  constructor(
    private readonly retryPolicyService: RetryPolicyService,
    private readonly scoringService: ScoringService,
    private readonly circuitBreaker: CircuitBreakerService,
    private readonly simulator: GatewaySimulatorService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  async route(context: PaymentContext): Promise<RoutingResult> {
    const policy = await this.retryPolicyService.getForMerchant(context.merchantId);
    let scoredGateways = await this.scoringService.rankGateways(context);
    scoredGateways = this.applyTreatmentOrdering(scoredGateways, context);
    const attempts: RoutingAttemptResult[] = [];
    const budgetStart = Date.now();
    this.logger.log(
      `Routing payment ${context.paymentId} method=${context.paymentMethod} merchant=${context.merchantId} candidates=${scoredGateways.length}`,
    );

    for (const candidate of scoredGateways) {
      if (attempts.length >= policy.maxAttempts) {
        break;
      }

      if (Date.now() - budgetStart > policy.latencyBudgetMs) {
        break;
      }

      const gatewayName = candidate.gateway.name;
      const canRoute = await this.circuitBreaker.canRoute(gatewayName, context.paymentMethod);
      if (!canRoute) {
        continue;
      }

      const attemptNumber = attempts.length + 1;
      const attemptStartMs = Date.now();

      try {
        const result = await this.simulator.callGateway(gatewayName, context);
        const latencyMs = Date.now() - attemptStartMs;
        await this.circuitBreaker.recordResult(gatewayName, context.paymentMethod, true, false);

        const attempt: RoutingAttemptResult = {
          gatewayName,
          attemptNumber,
          status: AttemptStatus.SUCCESS,
          latencyMs,
          gatewayTxnId: result.gatewayTxnId,
          requestPayload: this.safeRequestPayload(context),
          responsePayload: { status: result.status, gatewayTxnId: result.gatewayTxnId, latencyMs: result.latencyMs },
        };
        attempts.push(attempt);
        this.publishAttempt(context, attempt);

        return {
          status: PaymentStatus.SUCCESS,
          gateway: gatewayName,
          attempts,
          scoredGateways,
          routingReason: 'Gateway succeeded',
        };
      } catch (error) {
        const latencyMs = Date.now() - attemptStartMs;

        if (error instanceof GatewayTimeoutError) {
          await this.circuitBreaker.recordResult(gatewayName, context.paymentMethod, false, true);
          const attempt: RoutingAttemptResult = {
            gatewayName,
            attemptNumber,
            status: AttemptStatus.TIMEOUT,
            latencyMs,
            errorCode: 'TIMEOUT',
            errorType: ErrorType.TIMEOUT,
            requestPayload: this.safeRequestPayload(context),
            responsePayload: { status: 'TIMEOUT' },
          };
          attempts.push(attempt);
          this.publishAttempt(context, attempt);

          return {
            status: PaymentStatus.PENDING_VERIFICATION,
            gateway: gatewayName,
            attempts,
            scoredGateways,
            routingReason: 'Gateway timed out; payment requires verification',
          };
        }

        if (error instanceof GatewayFailureError) {
          const classification = classifyError(error.code);
          await this.circuitBreaker.recordResult(gatewayName, context.paymentMethod, false, false);
          const attempt: RoutingAttemptResult = {
            gatewayName,
            attemptNumber,
            status: AttemptStatus.FAILED,
            latencyMs,
            errorCode: error.code,
            errorType: classification.type,
            requestPayload: this.safeRequestPayload(context),
            responsePayload: { status: 'FAILED', errorCode: error.code },
          };
          attempts.push(attempt);
          this.publishAttempt(context, attempt);

          if (classification.type === ErrorType.NON_RETRYABLE) {
            return {
              status: PaymentStatus.FAILED,
              gateway: gatewayName,
              attempts,
              scoredGateways,
              routingReason: `Non-retryable gateway failure: ${error.code}`,
            };
          }

          continue;
        }

        await this.circuitBreaker.recordResult(gatewayName, context.paymentMethod, false, false);
        const attempt: RoutingAttemptResult = {
          gatewayName,
          attemptNumber,
          status: AttemptStatus.FAILED,
          latencyMs,
          errorCode: 'UNKNOWN_GATEWAY_ERROR',
          errorType: ErrorType.RETRYABLE,
          requestPayload: this.safeRequestPayload(context),
          responsePayload: { status: 'FAILED', errorCode: 'UNKNOWN_GATEWAY_ERROR' },
        };
        attempts.push(attempt);
        this.publishAttempt(context, attempt);
      }
    }

    return {
      status: PaymentStatus.FAILED,
      gateway: null,
      attempts,
      scoredGateways,
      routingReason: attempts.length === 0 ? 'No routeable gateways available' : 'All retryable gateway attempts failed',
    };
  }

  private safeRequestPayload(context: PaymentContext): Record<string, unknown> {
    return {
      paymentId: context.paymentId,
      merchantId: context.merchantId,
      customerId: context.customerId,
      paymentMethod: context.paymentMethod,
      amountMinor: context.amountMinor,
      bank: context.bank,
    };
  }

  private applyTreatmentOrdering(scoredGateways: Awaited<ReturnType<ScoringService['rankGateways']>>, context: PaymentContext) {
    if (context.variant !== 'TREATMENT' || !context.treatmentConfig) {
      return scoredGateways;
    }

    const override = context.treatmentConfig.gatewayOrderOverride;
    if (!Array.isArray(override)) {
      return scoredGateways;
    }

    const order = override.filter((gatewayName): gatewayName is string => typeof gatewayName === 'string');
    this.logger.log(`Applying treatment gateway order for payment ${context.paymentId}: ${order.join(',')}`);
    const orderIndex = new Map(order.map((gatewayName, index) => [gatewayName, index]));
    return [...scoredGateways].sort((a, b) => {
      const aIndex = orderIndex.get(a.gateway.name) ?? Number.MAX_SAFE_INTEGER;
      const bIndex = orderIndex.get(b.gateway.name) ?? Number.MAX_SAFE_INTEGER;
      if (aIndex !== bIndex) {
        return aIndex - bIndex;
      }

      return b.score - a.score;
    });
  }

  private publishAttempt(context: PaymentContext, attempt: RoutingAttemptResult): void {
    this.kafkaProducer
      .publishAttemptEvent({
        event_id: uuidv4(),
        payment_id: context.paymentId,
        merchant_id: context.merchantId,
        customer_id: context.customerId,
        gateway_name: attempt.gatewayName,
        payment_method: context.paymentMethod,
        bank: context.bank,
        amount_minor: context.amountMinor,
        attempt_number: attempt.attemptNumber,
        status: attempt.status,
        error_code: attempt.errorCode ?? null,
        error_type: attempt.errorType ?? null,
        latency_ms: attempt.latencyMs,
        experiment_id: context.experimentId,
        variant: context.variant,
        timestamp: new Date().toISOString(),
      })
      .catch((error) => this.logger.error('Failed to publish payment attempt event', error));
  }
}
