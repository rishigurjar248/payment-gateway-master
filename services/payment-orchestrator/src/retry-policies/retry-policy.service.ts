import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateRetryPolicyDto } from './dto/update-retry-policy.dto';
import { RetryPolicy } from './entities/retry-policy.entity';

@Injectable()
export class RetryPolicyService {
  constructor(
    @InjectRepository(RetryPolicy)
    private readonly retryPolicyRepository: Repository<RetryPolicy>,
  ) {}

  async getForMerchant(merchantId: string): Promise<RetryPolicy> {
    const policy = await this.retryPolicyRepository.findOne({ where: { merchantId, enabled: true } });
    if (policy) {
      return policy;
    }

    return this.retryPolicyRepository.create({
      merchantId,
      maxAttempts: 3,
      latencyBudgetMs: 10000,
      retryOnTimeout: false,
      enabled: true,
    });
  }

  findAll(): Promise<RetryPolicy[]> {
    return this.retryPolicyRepository.find({ order: { merchantId: 'ASC' } });
  }

  async upsert(merchantId: string, dto: UpdateRetryPolicyDto): Promise<RetryPolicy> {
    const existing = await this.retryPolicyRepository.findOne({ where: { merchantId } });
    const policy = this.retryPolicyRepository.create({
      ...(existing ?? {
        merchantId,
        maxAttempts: 3,
        latencyBudgetMs: 10000,
        retryOnTimeout: false,
        enabled: true,
      }),
      ...dto,
      merchantId,
    });

    return this.retryPolicyRepository.save(policy);
  }
}
