import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { InternalApiGuard } from '../common/guards/internal-api.guard';
import { UpdateRetryPolicyDto } from './dto/update-retry-policy.dto';
import { RetryPolicyService } from './retry-policy.service';

@Controller('retry-policy')
@UseGuards(InternalApiGuard)
export class RetryPolicyController {
  constructor(private readonly retryPolicyService: RetryPolicyService) {}

  @Get()
  findAll() {
    return this.retryPolicyService.findAll();
  }

  @Get(':merchantId')
  getForMerchant(@Param('merchantId') merchantId: string) {
    return this.retryPolicyService.getForMerchant(merchantId);
  }

  @Put(':merchantId')
  upsert(@Param('merchantId') merchantId: string, @Body() dto: UpdateRetryPolicyDto) {
    return this.retryPolicyService.upsert(merchantId, dto);
  }
}
