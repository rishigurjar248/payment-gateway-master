import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { InternalApiGuard } from '../common/guards/internal-api.guard';
import { BanditService } from './bandit.service';

@Controller('bandit')
export class BanditController {
  constructor(private readonly banditService: BanditService) {}

  @Get('state/:segment')
  getState(@Param('segment') segment: string) {
    return this.banditService.getBanditState(segment);
  }

  @Get('order/:segment')
  sampleOrder(@Param('segment') segment: string, @Query('gateways') gateways: string) {
    return this.banditService.sampleGatewayOrder(
      segment,
      gateways
        .split(',')
        .map((gateway) => gateway.trim())
        .filter(Boolean),
    );
  }

  @Post('reset/:segment/:gatewayName')
  @UseGuards(InternalApiGuard)
  reset(@Param('segment') segment: string, @Param('gatewayName') gatewayName: string) {
    return this.banditService.reset(segment, gatewayName);
  }
}
