import { AttemptStatus, ErrorType } from './entities/payment-attempt.entity';
import { PaymentStatus } from './entities/payment.entity';
import { ScoredGateway } from '../scoring/scoring.types';

export interface PaymentContext {
  paymentId: string;
  merchantId: string;
  customerId: string;
  paymentMethod: string;
  bank: string | null;
  amountMinor: number;
  instrument: Record<string, unknown>;
  experimentId: string | null;
  variant: string | null;
  treatmentConfig: Record<string, unknown> | null;
  banditUsed: boolean;
}

export interface RoutingAttemptResult {
  gatewayName: string;
  attemptNumber: number;
  status: AttemptStatus;
  latencyMs: number;
  gatewayTxnId?: string;
  errorCode?: string | null;
  errorType?: ErrorType | null;
  requestPayload?: Record<string, unknown> | null;
  responsePayload?: Record<string, unknown> | null;
}

export interface RoutingResult {
  status: PaymentStatus.SUCCESS | PaymentStatus.FAILED | PaymentStatus.PENDING_VERIFICATION;
  gateway: string | null;
  attempts: RoutingAttemptResult[];
  scoredGateways: ScoredGateway[];
  routingReason: string;
}
