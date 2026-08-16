import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { InternalApiGuard } from '../common/guards/internal-api.guard';
import { UpdateGatewayDto } from './dto/update-gateway.dto';
import { GatewaySimulatorService } from './gateway-simulator.service';
import { GatewaysService } from './gateways.service';

@Controller('gateways')
export class GatewaysController {
  constructor(
    private readonly gatewaysService: GatewaysService,
    private readonly gatewaySimulator: GatewaySimulatorService,
  ) {}

  @Get()
  findAll() {
    return this.gatewaysService.findAll();
  }

  @Get(':name')
  findByName(@Param('name') name: string) {
    return this.gatewaysService.findByName(name);
  }

  @Patch(':name')
  @UseGuards(InternalApiGuard)
  async update(@Param('name') name: string, @Body() dto: UpdateGatewayDto) {
    const gateway = await this.gatewaysService.update(name, dto);
    this.gatewaySimulator.invalidateCache(name);
    return gateway;
  }
}
