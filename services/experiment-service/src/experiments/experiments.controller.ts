import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { InternalApiGuard } from '../common/guards/internal-api.guard';
import { CreateExperimentDto } from './dto/create-experiment.dto';
import { UpdateExperimentDto } from './dto/update-experiment.dto';
import { ExperimentsService } from './experiments.service';

@Controller('experiments')
export class ExperimentsController {
  constructor(private readonly experimentsService: ExperimentsService) {}

  @Post()
  @UseGuards(InternalApiGuard)
  create(@Body() dto: CreateExperimentDto) {
    return this.experimentsService.create(dto);
  }

  @Get()
  findAll() {
    return this.experimentsService.findAll();
  }

  @Get('assign')
  assign(
    @Query('customerId') customerId: string,
    @Query('method') method = 'UPI',
    @Query('segment') segment?: string,
  ) {
    return this.experimentsService.assignVariant(customerId, method, segment);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.experimentsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(InternalApiGuard)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExperimentDto) {
    return this.experimentsService.update(id, dto);
  }

  @Post(':id/pause')
  @UseGuards(InternalApiGuard)
  pause(@Param('id', ParseUUIDPipe) id: string) {
    return this.experimentsService.pause(id);
  }

  @Post(':id/complete')
  @UseGuards(InternalApiGuard)
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.experimentsService.complete(id);
  }

  @Get(':id/results')
  getResults(@Param('id', ParseUUIDPipe) id: string) {
    return this.experimentsService.getResults(id);
  }
}
