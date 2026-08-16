import { PaymentStatus } from '../entities/payment.entity';

export interface PaymentResponseDto {
  paymentId: string;
  status: PaymentStatus;
  finalGateway: string | null;
  totalAttempts: number;
  totalLatencyMs: number;
  message: string;
}
