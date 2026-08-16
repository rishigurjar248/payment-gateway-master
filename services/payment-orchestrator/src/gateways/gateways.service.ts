import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateGatewayDto } from './dto/update-gateway.dto';
import { Gateway } from './entities/gateway.entity';

@Injectable()
export class GatewaysService {
  constructor(
    @InjectRepository(Gateway)
    private readonly gatewayRepository: Repository<Gateway>,
  ) {}

  findAll(): Promise<Gateway[]> {
    return this.gatewayRepository.find({ order: { name: 'ASC' } });
  }

  async findByName(name: string): Promise<Gateway> {
    const gateway = await this.gatewayRepository.findOne({ where: { name } });
    if (!gateway) {
      throw new NotFoundException(`Gateway ${name} not found`);
    }

    return gateway;
  }

  async update(name: string, dto: UpdateGatewayDto): Promise<Gateway> {
    const gateway = await this.findByName(name);
    Object.assign(gateway, dto);
    return this.gatewayRepository.save(gateway);
  }
}
