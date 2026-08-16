import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { Repository } from 'typeorm';
import { Gateway } from '../gateways/entities/gateway.entity';
import { PaymentContext } from '../payments/payments.types';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { HotMetrics, ScoredGateway } from './scoring.types';

const WEIGHTS = {
  successRate: 0.35,
  latency: 0.25,
  methodAffinity: 0.15,
  bankAffinity: 0.12,
  amountFit: 0.08,
  timeOfDay: 0.05,
};

@Injectable()
export class ScoringService {
  constructor(
    @InjectRepository(Gateway)
    private readonly gatewayRepository: Repository<Gateway>,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async rankGateways(context: PaymentContext): Promise<ScoredGateway[]> {
    const gateways = await this.gatewayRepository.find({ where: { enabled: true } });
    const candidates = gateways.filter((gateway) => gateway.supportedMethods.includes(context.paymentMethod));
    const scored = await Promise.all(
      candidates.map(async (gateway) => {
        const hotMetrics = await this.getHotMetrics(gateway.name, context.paymentMethod);
        return this.scoreGateway(gateway, hotMetrics, context);
      }),
    );

    return scored.sort((a, b) => b.score - a.score);
  }

  scoreGateway(gateway: Gateway, hotMetrics: HotMetrics | null, context: PaymentContext): ScoredGateway {
    const successScore = (hotMetrics?.success_rate_5m ?? gateway.successRate) * 100;
    const latencyScore = Math.max(0, 100 - (hotMetrics?.p95_5m ?? gateway.baseLatencyMs) / 30);
    const methodScore = (gateway.methodAffinity[context.paymentMethod] ?? 0.5) * 100;
    const bankScore = context.bank ? (gateway.bankAffinity[context.bank] ?? 0.5) * 100 : 50;
    const amountScore = this.scoreAmount(gateway, context.amountMinor);
    const timeScore = this.scoreTimeOfDay(gateway, new Date());

    const score =
      successScore * WEIGHTS.successRate +
      latencyScore * WEIGHTS.latency +
      methodScore * WEIGHTS.methodAffinity +
      bankScore * WEIGHTS.bankAffinity +
      amountScore * WEIGHTS.amountFit +
      timeScore * WEIGHTS.timeOfDay;

    return {
      gateway,
      score: Number(score.toFixed(2)),
      factors: {
        successScore: Number(successScore.toFixed(2)),
        latencyScore: Number(latencyScore.toFixed(2)),
        methodScore: Number(methodScore.toFixed(2)),
        bankScore: Number(bankScore.toFixed(2)),
        amountScore: Number(amountScore.toFixed(2)),
        timeScore: Number(timeScore.toFixed(2)),
      },
    };
  }

  scoreAmount(gateway: Gateway, amountMinor: number): number {
    if (amountMinor < 50_000) {
      return (gateway.amountTiers.small ?? 0.5) * 100;
    }
    if (amountMinor <= 1_000_000) {
      return (gateway.amountTiers.medium ?? 0.5) * 100;
    }
    return (gateway.amountTiers.large ?? 0.5) * 100;
  }

  scoreTimeOfDay(gateway: Gateway, now: Date): number {
    const penalty = gateway.timePenalties[now.getHours().toString()];
    return penalty === undefined ? 50 : 50 + penalty;
  }

  private async getHotMetrics(gatewayName: string, paymentMethod: string): Promise<HotMetrics | null> {
    const metrics = await this.redis.hgetall(`metrics:hot:${gatewayName}:${paymentMethod}`);
    if (!metrics || Object.keys(metrics).length === 0) {
      return null;
    }

    return {
      success_rate_5m: parseNumber(metrics.success_rate_5m),
      p95_5m: parseNumber(metrics.p95_5m),
    };
  }
}

function parseNumber(value?: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
