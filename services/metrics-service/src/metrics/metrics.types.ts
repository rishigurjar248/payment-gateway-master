export interface PaymentAttemptEvent {
  event_id: string;
  payment_id: string;
  merchant_id: string;
  customer_id: string;
  gateway_name: string;
  payment_method: string;
  bank: string | null;
  amount_minor: number;
  attempt_number: number;
  status: 'SUCCESS' | 'FAILED' | 'TIMEOUT';
  error_code: string | null;
  error_type: string | null;
  latency_ms: number;
  experiment_id: string | null;
  variant: string | null;
  timestamp: string;
}

export interface AttemptRecord {
  timestamp: number;
  gatewayName: string;
  paymentMethod: string;
  status: 'SUCCESS' | 'FAILED' | 'TIMEOUT';
  latencyMs: number;
}

export interface WindowStats {
  windowSeconds: number;
  successCount: number;
  failureCount: number;
  timeoutCount: number;
  totalCount: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  successRate: number;
}
