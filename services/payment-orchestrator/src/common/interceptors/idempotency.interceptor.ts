import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { createHash } from 'crypto';
import Redis from 'ioredis';
import { Observable, catchError, from, map, mergeMap, of, throwError } from 'rxjs';
import { REDIS_CLIENT } from '../../redis/redis.constants';

const IDEMPOTENCY_TTL_SECONDS = 86_400;
const IN_FLIGHT_TTL_SECONDS = 30;
const IN_FLIGHT_VALUE = '__IN_FLIGHT__';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<{ header(name: string): string | undefined; body: unknown }>();
    const idempotencyKey = request.header('idempotency-key')?.trim();

    if (!idempotencyKey) {
      throw new BadRequestException('idempotency-key header is required');
    }

    if (idempotencyKey.length > 128) {
      throw new BadRequestException('idempotency-key must be 128 characters or fewer');
    }

    const responseKey = `idempotency:${idempotencyKey}`;
    const hashKey = `idempotency:hash:${idempotencyKey}`;
    const bodyHash = this.hashBody(request.body);

    const [storedHash, cachedResponse] = await Promise.all([this.redis.get(hashKey), this.redis.get(responseKey)]);
    if (storedHash && storedHash !== bodyHash) {
      throw new ConflictException('idempotency-key has already been used with a different request body');
    }

    if (cachedResponse && cachedResponse !== IN_FLIGHT_VALUE) {
      return of(JSON.parse(cachedResponse));
    }

    if (cachedResponse === IN_FLIGHT_VALUE) {
      throw new ConflictException('A request with this idempotency-key is already in progress');
    }

    const lockAcquired = await this.redis.set(responseKey, IN_FLIGHT_VALUE, 'EX', IN_FLIGHT_TTL_SECONDS, 'NX');
    if (lockAcquired !== 'OK') {
      const latestResponse = await this.redis.get(responseKey);
      if (latestResponse && latestResponse !== IN_FLIGHT_VALUE) {
        return of(JSON.parse(latestResponse));
      }

      throw new ConflictException('A request with this idempotency-key is already in progress');
    }

    await this.redis.set(hashKey, bodyHash, 'EX', IDEMPOTENCY_TTL_SECONDS, 'NX');

    return next.handle().pipe(
      mergeMap((response) =>
        from(this.cacheResponse(responseKey, hashKey, bodyHash, response)).pipe(map(() => response)),
      ),
      catchError((error) =>
        from(this.redis.del(responseKey)).pipe(
          mergeMap(() => throwError(() => error)),
        ),
      ),
    );
  }

  private async cacheResponse(responseKey: string, hashKey: string, bodyHash: string, response: unknown): Promise<void> {
    await this.redis
      .multi()
      .set(responseKey, JSON.stringify(response), 'EX', IDEMPOTENCY_TTL_SECONDS)
      .set(hashKey, bodyHash, 'EX', IDEMPOTENCY_TTL_SECONDS)
      .exec();
  }

  private hashBody(body: unknown): string {
    return createHash('sha256').update(stableStringify(body)).digest('hex');
  }
}

function stableStringify(value: unknown): string {
  if (value === undefined) {
    return 'undefined';
  }

  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? String(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`;
}
