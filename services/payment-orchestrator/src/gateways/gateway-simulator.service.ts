import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { PaymentContext } from '../payments/payments.types';
import { Gateway } from './entities/gateway.entity';
import { GatewayFailureError, GatewayTimeoutError } from './gateway-errors';

const FAILURE_CODES = ['NETWORK_ERROR', 'BANK_DECLINED', 'INSUFFICIENT_FUNDS', 'INVALID_VPA', 'CARD_BLOCKED', 'HTTP_500'];
const CACHE_TTL_MS = 30_000;

interface CachedGateway {
  gateway: Gateway;
  expiresAt: number;
}

export interface GatewayResponse {
  status: 'SUCCESS';
  gatewayTxnId: string;
  latencyMs: number;
}

@Injectable()
export class GatewaySimulatorService {
  private readonly cache = new Map<string, CachedGateway>();

  constructor(
    @InjectRepository(Gateway)
    private readonly gatewayRepository: Repository<Gateway>,
    private readonly config: ConfigService,
  ) {}

  async callGateway(gatewayName: string, payload: PaymentContext): Promise<GatewayResponse> {
    const gateway = await this.getGateway(gatewayName);
    const gatewayTimeoutMs = this.config.get<number>('gatewayTimeoutMs') ?? 2500;
    const latencyMs = Math.round(gateway.baseLatencyMs + Math.random() * 200);

    if (latencyMs > gatewayTimeoutMs || Math.random() < 0.05) {
      await sleep(Math.min(latencyMs, gatewayTimeoutMs));
      throw new GatewayTimeoutError(gatewayName);
    }

    await sleep(latencyMs);

    const effectiveSuccessRate = this.adjustSuccessRate(gateway, payload);
    if (Math.random() < effectiveSuccessRate) {
      return {
        status: 'SUCCESS',
        gatewayTxnId: `txn_${uuidv4()}`,
        latencyMs,
      };
    }

    const errorCode = FAILURE_CODES[Math.floor(Math.random() * FAILURE_CODES.length)];
    throw new GatewayFailureError(gatewayName, errorCode);
  }

  async checkStatus(_gatewayName: string, _gatewayTxnId: string): Promise<'SETTLED' | 'FAILED' | 'PENDING'> {
    await sleep(100 + Math.random() * 150);
    const roll = Math.random();
    if (roll < 0.7) {
      return 'SETTLED';
    }
    if (roll < 0.9) {
      return 'FAILED';
    }
    return 'PENDING';
  }

  invalidateCache(gatewayName?: string): void {
    if (gatewayName) {
      this.cache.delete(gatewayName);
      return;
    }

    this.cache.clear();
  }

  private async getGateway(name: string): Promise<Gateway> {
    const cached = this.cache.get(name);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.gateway;
    }

    const gateway = await this.gatewayRepository.findOne({ where: { name, enabled: true } });
    if (!gateway) {
      throw new NotFoundException(`Gateway ${name} not found or disabled`);
    }

    this.cache.set(name, { gateway, expiresAt: Date.now() + CACHE_TTL_MS });
    return gateway;
  }

  private adjustSuccessRate(gateway: Gateway, payload: PaymentContext): number {
    const methodAffinity = gateway.methodAffinity[payload.paymentMethod] ?? 1;
    const bankAffinity = payload.bank ? (gateway.bankAffinity[payload.bank] ?? 1) : 1;
    const hourPenalty = gateway.timePenalties[new Date().getHours().toString()] ?? 0;
    const adjusted = gateway.successRate * methodAffinity * bankAffinity + hourPenalty / 100;
    return Math.max(0, Math.min(1, adjusted));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
