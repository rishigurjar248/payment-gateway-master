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

export interface PaymentCompletedEvent {
  event_id: string;
  payment_id: string;
  merchant_id: string;
  customer_id: string;
  final_status: 'SUCCESS' | 'FAILED' | 'PENDING_VERIFICATION';
  final_gateway: string | null;
  total_attempts: number;
  total_latency_ms: number;
  experiment_id: string | null;
  variant: string | null;
  timestamp: string;
}
