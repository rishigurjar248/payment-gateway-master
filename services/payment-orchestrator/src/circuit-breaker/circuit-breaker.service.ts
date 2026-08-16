import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { CircuitBreakerState, CircuitState } from './circuit-breaker.types';

const FAILURE_THRESHOLD = 5;
const FAILURE_RATE_THRESHOLD = 0.6;
const MIN_REQUESTS_FOR_RATE = 10;
const RECOVERY_TIMEOUT_SEC = 30;
const PROBE_TRAFFIC_RATE = 0.1;
const PROBE_SUCCESS_THRESHOLD = 3;

@Injectable()
export class CircuitBreakerService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async canRoute(gatewayName: string, method: string): Promise<boolean> {
    const key = this.key(gatewayName, method);
    const state = await this.readState(key);

    if (!state || state.state === CircuitState.CLOSED) {
      return true;
    }

    if (state.state === CircuitState.OPEN) {
      const elapsedMs = Date.now() - state.lastFailureTs;
      if (elapsedMs > RECOVERY_TIMEOUT_SEC * 1000) {
        await this.redis
          .multi()
          .hset(key, {
            state: CircuitState.HALF_OPEN,
            probeCount: 0,
          })
          .exec();
        return Math.random() < PROBE_TRAFFIC_RATE;
      }

      return false;
    }

    return Math.random() < PROBE_TRAFFIC_RATE;
  }

  async recordResult(gatewayName: string, method: string, success: boolean, isTimeout: boolean): Promise<void> {
    const key = this.key(gatewayName, method);
    const existing = (await this.readState(key)) ?? this.defaultState();

    if (existing.state === CircuitState.HALF_OPEN) {
      if (success) {
        const probeCount = existing.probeCount + 1;
        if (probeCount >= PROBE_SUCCESS_THRESHOLD) {
          await this.writeState(key, this.defaultState());
          return;
        }

        await this.redis.hset(key, { ...existing, probeCount });
        return;
      }

      await this.redis.hset(key, {
        ...existing,
        state: CircuitState.OPEN,
        probeCount: 0,
        lastFailureTs: Date.now(),
      });
      return;
    }

    const recentAttempts = Math.min(existing.recentAttempts + 1, MIN_REQUESTS_FOR_RATE);
    const recentSuccesses = Math.min(existing.recentSuccesses + (success ? 1 : 0), recentAttempts);
    const failureCount = success ? 0 : existing.failureCount + 1;
    const successRate = recentAttempts === 0 ? 1 : recentSuccesses / recentAttempts;
    const shouldOpen =
      !success &&
      (isTimeout ||
        failureCount >= FAILURE_THRESHOLD ||
        (recentAttempts >= MIN_REQUESTS_FOR_RATE && successRate < FAILURE_RATE_THRESHOLD));

    await this.writeState(key, {
      state: shouldOpen ? CircuitState.OPEN : CircuitState.CLOSED,
      failureCount,
      lastFailureTs: shouldOpen || !success ? Date.now() : existing.lastFailureTs,
      probeCount: 0,
      recentSuccesses,
      recentAttempts,
    });
  }

  async getStatus(): Promise<Record<string, CircuitBreakerState>> {
    const keys = await this.redis.keys('circuit_breaker:*');
    const entries = await Promise.all(
      keys.map(async (key) => {
        const state = await this.readState(key);
        return [key, state] as const;
      }),
    );

    return Object.fromEntries(entries.filter((entry): entry is readonly [string, CircuitBreakerState] => Boolean(entry[1])));
  }

  async forceOpen(gatewayName: string, method: string): Promise<void> {
    await this.writeState(this.key(gatewayName, method), {
      ...this.defaultState(),
      state: CircuitState.OPEN,
      failureCount: FAILURE_THRESHOLD,
      lastFailureTs: Date.now(),
    });
  }

  async forceClose(gatewayName: string, method: string): Promise<void> {
    await this.writeState(this.key(gatewayName, method), this.defaultState());
  }

  private key(gatewayName: string, method: string): string {
    return `circuit_breaker:${gatewayName}:${method}`;
  }

  private defaultState(): CircuitBreakerState {
    return {
      state: CircuitState.CLOSED,
      failureCount: 0,
      lastFailureTs: 0,
      probeCount: 0,
      recentSuccesses: 0,
      recentAttempts: 0,
    };
  }

  private async readState(key: string): Promise<CircuitBreakerState | null> {
    const raw = await this.redis.hgetall(key);
    if (!raw || Object.keys(raw).length === 0) {
      return null;
    }

    return {
      state: (raw.state as CircuitState) ?? CircuitState.CLOSED,
      failureCount: Number(raw.failureCount ?? 0),
      lastFailureTs: Number(raw.lastFailureTs ?? 0),
      probeCount: Number(raw.probeCount ?? 0),
      recentSuccesses: Number(raw.recentSuccesses ?? 0),
      recentAttempts: Number(raw.recentAttempts ?? 0),
    };
  }

  private async writeState(key: string, state: CircuitBreakerState): Promise<void> {
    await this.redis.multi().hset(key, state).exec();
  }
}
