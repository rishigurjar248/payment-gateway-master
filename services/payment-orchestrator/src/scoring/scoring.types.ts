import { Gateway } from '../gateways/entities/gateway.entity';

export interface HotMetrics {
  success_rate_5m?: number;
  p95_5m?: number;
}

export interface ScoredGateway {
  gateway: Gateway;
  score: number;
  factors: {
    successScore: number;
    latencyScore: number;
    methodScore: number;
    bankScore: number;
    amountScore: number;
    timeScore: number;
  };
}
