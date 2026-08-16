import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Gateway } from './entities/gateway.entity';
import { GatewaySimulatorService } from './gateway-simulator.service';
import { GatewaysController } from './gateways.controller';
import { GatewaysService } from './gateways.service';

@Module({
  imports: [TypeOrmModule.forFeature([Gateway])],
  controllers: [GatewaysController],
  providers: [GatewaysService, GatewaySimulatorService],
  exports: [GatewaysService, GatewaySimulatorService, TypeOrmModule],
})
export class GatewaysModule {}
