import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { PaymentMethod } from '../payments/entities/payment.entity';
import { PaymentContext } from '../payments/payments.types';
import { ScoringService } from './scoring.service';

@Controller('scoring')
export class ScoringController {
  constructor(private readonly scoringService: ScoringService) {}

  @Get('debug')
  async debug(
    @Query('method') method: PaymentMethod,
    @Query('amountMinor') amountMinorRaw: string,
    @Query('bank') bank?: string,
  ) {
    if (!Object.values(PaymentMethod).includes(method)) {
      throw new BadRequestException('method must be one of UPI, CARD, NETBANKING, WALLET');
    }

    const amountMinor = Number(amountMinorRaw);
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
      throw new BadRequestException('amountMinor must be a positive integer');
    }

    const context: PaymentContext = {
      paymentId: 'debug',
      merchantId: 'debug',
      customerId: 'debug',
      paymentMethod: method,
      amountMinor,
      instrument: {},
      bank: bank?.trim().toUpperCase() || null,
      experimentId: null,
      variant: null,
      treatmentConfig: null,
      banditUsed: false,
    };

    const rankedGateways = await this.scoringService.rankGateways(context);
    return {
      context,
      rankedGateways: rankedGateways.map((scored) => ({
        gatewayName: scored.gateway.name,
        displayName: scored.gateway.displayName,
        score: scored.score,
        factors: scored.factors,
      })),
    };
  }
}
