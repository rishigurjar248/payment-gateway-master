import { Module } from '@nestjs/common';
import { BanditController } from './bandit.controller';
import { BanditService } from './bandit.service';

@Module({
  controllers: [BanditController],
  providers: [BanditService],
  exports: [BanditService],
})
export class BanditModule {}
