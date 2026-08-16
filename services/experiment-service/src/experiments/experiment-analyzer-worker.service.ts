import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExperimentVariant } from './entities/experiment-assignment.entity';
import { ExperimentOutcome } from './entities/experiment-outcome.entity';
import { Experiment, ExperimentStatus } from './entities/experiment.entity';

@Injectable()
export class ExperimentAnalyzerWorkerService {
  private readonly logger = new Logger(ExperimentAnalyzerWorkerService.name);
  private running = false;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Experiment)
    private readonly experimentRepository: Repository<Experiment>,
    @InjectRepository(ExperimentOutcome)
    private readonly outcomeRepository: Repository<ExperimentOutcome>,
  ) {}

  @Cron('0 * * * * *')
  async analyze(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      const experiments = await this.experimentRepository.find({ where: { status: ExperimentStatus.ACTIVE } });
      for (const experiment of experiments) {
        await this.analyzeExperiment(experiment);
      }
    } finally {
      this.running = false;
    }
  }

  private async analyzeExperiment(experiment: Experiment): Promise<void> {
    const outcomes = await this.outcomeRepository.find({ where: { experimentId: experiment.id } });
    const minSamples = this.config.getOrThrow<number>('guardrails.minSamples');
    if (outcomes.length < minSamples) {
      return;
    }

    const control = stats(outcomes.filter((outcome) => outcome.variant === ExperimentVariant.CONTROL));
    const treatment = stats(outcomes.filter((outcome) => outcome.variant === ExperimentVariant.TREATMENT));
    if (control.samples < minSamples / 2 || treatment.samples < minSamples / 2) {
      return;
    }

    const maxSuccessDrop = this.config.getOrThrow<number>('guardrails.maxSuccessDrop');
    const maxLatencyMultiplier = this.config.getOrThrow<number>('guardrails.maxLatencyMultiplier');
    const successDrop = control.successRate - treatment.successRate;
    const latencyMultiplier = control.averageLatencyMs === 0 ? 1 : treatment.averageLatencyMs / control.averageLatencyMs;

    if (successDrop > maxSuccessDrop || latencyMultiplier > maxLatencyMultiplier) {
      experiment.status = ExperimentStatus.PAUSED;
      await this.experimentRepository.save(experiment);
      this.logger.warn(`Paused experiment ${experiment.id} due to guardrail breach`);
      return;
    }

    if (outcomes.length >= minSamples * 10 && treatment.successRate > control.successRate) {
      experiment.status = ExperimentStatus.COMPLETED;
      await this.experimentRepository.save(experiment);
      this.logger.log(`Completed experiment ${experiment.id}; treatment is ahead after sufficient samples`);
    }
  }
}

function stats(outcomes: ExperimentOutcome[]): { samples: number; successRate: number; averageLatencyMs: number } {
  const successCount = outcomes.filter((outcome) => outcome.finalStatus === 'SUCCESS').length;
  return {
    samples: outcomes.length,
    successRate: outcomes.length === 0 ? 0 : successCount / outcomes.length,
    averageLatencyMs:
      outcomes.length === 0 ? 0 : outcomes.reduce((sum, outcome) => sum + outcome.totalLatencyMs, 0) / outcomes.length,
  };
}
