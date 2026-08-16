import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BanditModule } from '../bandit/bandit.module';
import { ExperimentAssignment } from './entities/experiment-assignment.entity';
import { ExperimentOutcome } from './entities/experiment-outcome.entity';
import { Experiment } from './entities/experiment.entity';
import { ExperimentAnalyzerWorkerService } from './experiment-analyzer-worker.service';
import { ExperimentsController } from './experiments.controller';
import { ExperimentsService } from './experiments.service';
import { KafkaConsumerService } from './kafka-consumer.service';

@Module({
  imports: [TypeOrmModule.forFeature([Experiment, ExperimentAssignment, ExperimentOutcome]), BanditModule],
  controllers: [ExperimentsController],
  providers: [ExperimentsService, KafkaConsumerService, ExperimentAnalyzerWorkerService],
})
export class ExperimentsModule {}
