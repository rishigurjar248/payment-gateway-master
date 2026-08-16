import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';

export interface BanditState {
  gatewayName: string;
  alpha: number;
  beta: number;
  totalSamples: number;
}

@Injectable()
export class BanditService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async getBanditState(segment: string): Promise<Record<string, BanditState>> {
    const keys = await this.redis.keys(`bandit:state:${segment}:*`);
    const states: Record<string, BanditState> = {};

    for (const key of keys) {
      const gatewayName = key.split(':').at(-1) ?? '';
      states[gatewayName] = await this.readState(segment, gatewayName);
    }

    return states;
  }

  async sampleGatewayOrder(segment: string, gatewayNames: string[]): Promise<string[]> {
    const sampled = await Promise.all(
      gatewayNames.map(async (gatewayName) => {
        const state = await this.readState(segment, gatewayName);
        return {
          gatewayName,
          score: sampleBeta(state.alpha, state.beta),
        };
      }),
    );

    return sampled.sort((a, b) => b.score - a.score).map((item) => item.gatewayName);
  }

  async updateBanditState(segment: string, gatewayName: string, success: boolean): Promise<BanditState> {
    const key = this.key(segment, gatewayName);
    const existing = await this.readState(segment, gatewayName);
    const alpha = existing.alpha + (success ? 1 : 0);
    const beta = existing.beta + (success ? 0 : 1);
    const totalSamples = existing.totalSamples + 1;
    await this.redis.hset(key, { alpha, beta, totalSamples });
    return { gatewayName, alpha, beta, totalSamples };
  }

  async reset(segment: string, gatewayName: string): Promise<BanditState> {
    await this.redis.hset(this.key(segment, gatewayName), { alpha: 1, beta: 1, totalSamples: 0 });
    return this.readState(segment, gatewayName);
  }

  private async readState(segment: string, gatewayName: string): Promise<BanditState> {
    const raw = await this.redis.hgetall(this.key(segment, gatewayName));
    return {
      gatewayName,
      alpha: Number(raw.alpha ?? 1),
      beta: Number(raw.beta ?? 1),
      totalSamples: Number(raw.totalSamples ?? 0),
    };
  }

  private key(segment: string, gatewayName: string): string {
    return `bandit:state:${segment}:${gatewayName}`;
  }
}

function sampleBeta(alpha: number, beta: number): number {
  const x = sampleGamma(alpha);
  const y = sampleGamma(beta);
  return x / (x + y);
}

function sampleGamma(shape: number): number {
  if (shape < 1) {
    return sampleGamma(shape + 1) * Math.pow(Math.random(), 1 / shape);
  }

  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);

  while (true) {
    let x = 0;
    let v = 0;
    do {
      x = normalSample();
      v = 1 + c * x;
    } while (v <= 0);

    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
      return d * v;
    }
  }
}

function normalSample(): number {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
