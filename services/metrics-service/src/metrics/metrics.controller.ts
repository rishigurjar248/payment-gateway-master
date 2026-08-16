import { Controller, Get, Param } from '@nestjs/common';
import { KafkaConsumerService } from './kafka-consumer.service';
import { MetricsService } from './metrics.service';

@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly metricsService: MetricsService,
    private readonly kafkaConsumer: KafkaConsumerService,
  ) {}

  @Get('gateways')
  async getAllGatewayMetrics() {
    return {
      gateways: await this.metricsService.getAllHotMetrics(),
    };
  }

  @Get('gateways/:name')
  async getGatewayMetrics(@Param('name') name: string) {
    return {
      gateway: name,
      methods: await this.metricsService.getGatewayHotMetrics(name),
    };
  }

  @Get('gateways/:name/:method')
  async getGatewayMethodMetrics(@Param('name') name: string, @Param('method') method: string) {
    return {
      gateway: name,
      method: method.toUpperCase(),
      metrics: await this.metricsService.getMethodHotMetrics(name, method.toUpperCase()),
    };
  }

  @Get('history/:name')
  getHistory(@Param('name') name: string) {
    return this.metricsService.getHistory(name);
  }

  @Get('health')
  health() {
    return {
      kafkaConsumerRunning: this.kafkaConsumer.isRunning(),
      bufferSizes: this.metricsService.getBufferSizes(),
    };
  }
}
