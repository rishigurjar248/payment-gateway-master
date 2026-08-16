import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IdempotencyInterceptor } from '../common/interceptors/idempotency.interceptor';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 100, ttl: 60_000 } })
  @UseInterceptors(IdempotencyInterceptor)
  create(@Body() dto: CreatePaymentDto) {
    return this.paymentsService.createPayment(dto);
  }

  @Get(':id')
  getPayment(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.getPayment(id);
  }

  @Get(':id/attempts')
  getAttempts(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.getAttempts(id);
  }

  @Get(':id/routing-decision')
  getRoutingDecision(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.getRoutingDecision(id);
  }

  @Get(':id/status-verification')
  getVerificationStatus(@Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.getVerificationStatus(id);
  }
}
