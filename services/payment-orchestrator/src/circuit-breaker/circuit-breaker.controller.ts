import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { InternalApiGuard } from '../common/guards/internal-api.guard';
import { CircuitBreakerService } from './circuit-breaker.service';

@Controller('circuit-breaker')
export class CircuitBreakerController {
  constructor(private readonly circuitBreakerService: CircuitBreakerService) {}

  @Get('status')
  getStatus() {
    return this.circuitBreakerService.getStatus();
  }

  @Post('force-open/:gatewayName/:method')
  @UseGuards(InternalApiGuard)
  async forceOpen(@Param('gatewayName') gatewayName: string, @Param('method') method: string) {
    await this.circuitBreakerService.forceOpen(gatewayName, method.toUpperCase());
    return { status: 'OPEN', gatewayName, method: method.toUpperCase() };
  }

  @Post('force-close/:gatewayName/:method')
  @UseGuards(InternalApiGuard)
  async forceClose(@Param('gatewayName') gatewayName: string, @Param('method') method: string) {
    await this.circuitBreakerService.forceClose(gatewayName, method.toUpperCase());
    return { status: 'CLOSED', gatewayName, method: method.toUpperCase() };
  }
}
