import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RetryPolicy } from './entities/retry-policy.entity';
import { RetryPolicyController } from './retry-policy.controller';
import { RetryPolicyService } from './retry-policy.service';

@Module({
  imports: [TypeOrmModule.forFeature([RetryPolicy])],
  controllers: [RetryPolicyController],
  providers: [RetryPolicyService],
  exports: [RetryPolicyService],
})
export class RetryPoliciesModule {}
