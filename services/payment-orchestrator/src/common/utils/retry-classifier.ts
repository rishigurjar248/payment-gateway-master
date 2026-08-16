import { ErrorType } from '../../payments/entities/payment-attempt.entity';

const NON_RETRYABLE_CODES = new Set(['BANK_DECLINED', 'INSUFFICIENT_FUNDS', 'INVALID_VPA', 'CARD_BLOCKED']);

export interface RetryClassification {
  type: ErrorType.RETRYABLE | ErrorType.NON_RETRYABLE;
}

export function classifyError(errorCode: string): RetryClassification {
  return {
    type: NON_RETRYABLE_CODES.has(errorCode) ? ErrorType.NON_RETRYABLE : ErrorType.RETRYABLE,
  };
}
