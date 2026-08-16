import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { Repository } from 'typeorm';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { GatewayMetric } from './entities/gateway-metric.entity';
import { AttemptRecord, PaymentAttemptEvent, WindowStats } from './metrics.types';

const WINDOW_SECONDS = [60, 300, 900, 3600] as const;
const MAX_WINDOW_MS = 3600 * 1000;

@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);
  private readonly buffers = new Map<string, AttemptRecord[]>();

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @InjectRepository(GatewayMetric)
    private readonly gatewayMetricRepository: Repository<GatewayMetric>,
  ) {}

  async recordAttempt(event: PaymentAttemptEvent): Promise<void> {
    const record: AttemptRecord = {
      timestamp: Date.parse(event.timestamp) || Date.now(),
      gatewayName: event.gateway_name,
      paymentMethod: event.payment_method,
      status: event.status,
      latencyMs: event.latency_ms,
    };

    const key = this.bufferKey(record.gatewayName, record.paymentMethod);
    const records = this.buffers.get(key) ?? [];
    records.push(record);
    const cutoff = Date.now() - MAX_WINDOW_MS;
    const trimmed = records.filter((item) => item.timestamp >= cutoff).sort((a, b) => a.timestamp - b.timestamp);
    this.buffers.set(key, trimmed);

    await this.writeHotMetrics(record.gatewayName, record.paymentMethod, this.computeWindows(trimmed));
    this.logger.debug(`Recorded attempt metric ${key} status=${record.status} latency=${record.latencyMs}ms`);
  }

  getBufferSizes(): Record<string, number> {
    return Object.fromEntries([...this.buffers.entries()].map(([key, records]) => [key, records.length]));
  }

  getWindowStats(gatewayName: string, paymentMethod: string): Record<number, WindowStats> {
    const records = this.buffers.get(this.bufferKey(gatewayName, paymentMethod)) ?? [];
    return this.computeWindows(records);
  }

  getBufferedKeys(): Array<{ gatewayName: string; paymentMethod: string }> {
    return [...this.buffers.keys()].map((key) => {
      const [gatewayName, paymentMethod] = key.split(':');
      return { gatewayName, paymentMethod };
    });
  }

  async getAllHotMetrics(): Promise<Record<string, Record<string, Record<string, string>>>> {
    const keys = await this.redis.keys('metrics:hot:*');
    const result: Record<string, Record<string, Record<string, string>>> = {};

    for (const key of keys) {
      const [, , gatewayName, paymentMethod] = key.split(':');
      result[gatewayName] ??= {};
      result[gatewayName][paymentMethod] = await this.redis.hgetall(key);
    }

    return result;
  }

  async getGatewayHotMetrics(gatewayName: string): Promise<Record<string, Record<string, string>>> {
    const keys = await this.redis.keys(`metrics:hot:${gatewayName}:*`);
    const methods: Record<string, Record<string, string>> = {};

    for (const key of keys) {
      const [, , , paymentMethod] = key.split(':');
      methods[paymentMethod] = await this.redis.hgetall(key);
    }

    return methods;
  }

  getMethodHotMetrics(gatewayName: string, paymentMethod: string): Promise<Record<string, string>> {
    return this.redis.hgetall(this.redisKey(gatewayName, paymentMethod));
  }

  getHistory(gatewayName: string): Promise<GatewayMetric[]> {
    return this.gatewayMetricRepository.find({
      where: { gatewayName },
      order: { windowStart: 'DESC' },
      take: 240,
    });
  }

  async flushToPostgres(): Promise<void> {
    const rows: GatewayMetric[] = [];
    const now = new Date();

    for (const { gatewayName, paymentMethod } of this.getBufferedKeys()) {
      const statsByWindow = this.getWindowStats(gatewayName, paymentMethod);
      for (const stats of Object.values(statsByWindow)) {
        rows.push(
          this.gatewayMetricRepository.create({
            gatewayName,
            paymentMethod,
            bank: null,
            windowStart: this.floorToMinute(now),
            windowSizeSeconds: stats.windowSeconds,
            successCount: stats.successCount,
            failureCount: stats.failureCount,
            timeoutCount: stats.timeoutCount,
            totalCount: stats.totalCount,
            p50LatencyMs: stats.p50LatencyMs,
            p95LatencyMs: stats.p95LatencyMs,
            successRate: stats.successRate,
          }),
        );
      }
    }

    if (rows.length > 0) {
      await this.gatewayMetricRepository.save(rows);
    }
  }

  private async writeHotMetrics(
    gatewayName: string,
    paymentMethod: string,
    statsByWindow: Record<number, WindowStats>,
  ): Promise<void> {
    const payload: Record<string, string | number> = {
      last_updated: new Date().toISOString(),
    };

    for (const [windowSecondsRaw, stats] of Object.entries(statsByWindow)) {
      const suffix = this.windowSuffix(Number(windowSecondsRaw));
      payload[`success_${suffix}`] = stats.successCount;
      payload[`fail_${suffix}`] = stats.failureCount;
      payload[`timeout_${suffix}`] = stats.timeoutCount;
      payload[`total_${suffix}`] = stats.totalCount;
      payload[`p50_${suffix}`] = stats.p50LatencyMs;
      payload[`p95_${suffix}`] = stats.p95LatencyMs;
      payload[`p99_${suffix}`] = stats.p99LatencyMs;
      payload[`success_rate_${suffix}`] = stats.successRate;
    }

    await this.redis.hset(this.redisKey(gatewayName, paymentMethod), payload);
  }

  private computeWindows(records: AttemptRecord[]): Record<number, WindowStats> {
    const now = Date.now();
    return Object.fromEntries(
      WINDOW_SECONDS.map((windowSeconds) => {
        const windowRecords = records.filter((record) => record.timestamp >= now - windowSeconds * 1000);
        return [windowSeconds, this.computeStats(windowSeconds, windowRecords)];
      }),
    );
  }

  private computeStats(windowSeconds: number, records: AttemptRecord[]): WindowStats {
    const successCount = records.filter((record) => record.status === 'SUCCESS').length;
    const failureCount = records.filter((record) => record.status === 'FAILED').length;
    const timeoutCount = records.filter((record) => record.status === 'TIMEOUT').length;
    const latencies = records.map((record) => record.latencyMs).sort((a, b) => a - b);
    const totalCount = records.length;

    return {
      windowSeconds,
      successCount,
      failureCount,
      timeoutCount,
      totalCount,
      p50LatencyMs: percentile(latencies, 0.5),
      p95LatencyMs: percentile(latencies, 0.95),
      p99LatencyMs: percentile(latencies, 0.99),
      successRate: totalCount === 0 ? 0 : Number((successCount / totalCount).toFixed(4)),
    };
  }

  private bufferKey(gatewayName: string, paymentMethod: string): string {
    return `${gatewayName}:${paymentMethod}`;
  }

  private redisKey(gatewayName: string, paymentMethod: string): string {
    return `metrics:hot:${gatewayName}:${paymentMethod}`;
  }

  private windowSuffix(windowSeconds: number): string {
    if (windowSeconds === 60) {
      return '1m';
    }
    if (windowSeconds === 300) {
      return '5m';
    }
    if (windowSeconds === 900) {
      return '15m';
    }
    return '60m';
  }

  private floorToMinute(date: Date): Date {
    const floored = new Date(date);
    floored.setSeconds(0, 0);
    return floored;
  }
}

function percentile(values: number[], ratio: number): number {
  if (values.length === 0) {
    return 0;
  }

  const index = Math.min(values.length - 1, Math.floor(values.length * ratio));
  return values[index];
}
