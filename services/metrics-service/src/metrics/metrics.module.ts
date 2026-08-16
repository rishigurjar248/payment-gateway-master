import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GatewayMetric } from './entities/gateway-metric.entity';
import { KafkaConsumerService } from './kafka-consumer.service';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { PgFlushWorkerService } from './pg-flush-worker.service';

@Module({
  imports: [TypeOrmModule.forFeature([GatewayMetric])],
  controllers: [MetricsController],
  providers: [MetricsService, KafkaConsumerService, PgFlushWorkerService],
})
export class MetricsModule {}
