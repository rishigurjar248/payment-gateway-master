export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export interface CircuitBreakerState {
  state: CircuitState;
  failureCount: number;
  lastFailureTs: number;
  probeCount: number;
  recentSuccesses: number;
  recentAttempts: number;
}
