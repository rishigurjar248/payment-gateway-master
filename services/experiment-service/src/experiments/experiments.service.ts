import { createHash } from 'crypto';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { CreateExperimentDto } from './dto/create-experiment.dto';
import { UpdateExperimentDto } from './dto/update-experiment.dto';
import { ExperimentAssignment, ExperimentVariant } from './entities/experiment-assignment.entity';
import { ExperimentOutcome } from './entities/experiment-outcome.entity';
import { Experiment, ExperimentStatus } from './entities/experiment.entity';

export interface AssignmentResult {
  experimentId: string | null;
  variant: ExperimentVariant | null;
  treatmentConfig: Record<string, unknown> | null;
}

@Injectable()
export class ExperimentsService {
  private readonly logger = new Logger(ExperimentsService.name);

  constructor(
    @InjectRepository(Experiment)
    private readonly experimentRepository: Repository<Experiment>,
    @InjectRepository(ExperimentAssignment)
    private readonly assignmentRepository: Repository<ExperimentAssignment>,
    @InjectRepository(ExperimentOutcome)
    private readonly outcomeRepository: Repository<ExperimentOutcome>,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async create(dto: CreateExperimentDto): Promise<Experiment> {
    const now = new Date();
    const experiment = this.experimentRepository.create({
      ...dto,
      status: ExperimentStatus.ACTIVE,
      targetMethods: dto.targetMethods.map((method) => method.toUpperCase()),
      startsAt: dto.startsAt ? new Date(dto.startsAt) : now,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
    });
    const saved = await this.experimentRepository.save(experiment);
    this.logger.log(`Created experiment ${saved.id} targeting methods=${saved.targetMethods.join(',')}`);
    return saved;
  }

  findAll(): Promise<Experiment[]> {
    return this.experimentRepository.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Experiment> {
    const experiment = await this.experimentRepository.findOne({ where: { id } });
    if (!experiment) {
      throw new NotFoundException(`Experiment ${id} not found`);
    }

    return experiment;
  }

  async update(id: string, dto: UpdateExperimentDto): Promise<Experiment> {
    const experiment = await this.findOne(id);
    Object.assign(experiment, {
      ...dto,
      targetMethods: dto.targetMethods?.map((method) => method.toUpperCase()) ?? experiment.targetMethods,
      startsAt: dto.startsAt === undefined ? experiment.startsAt : dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt === undefined ? experiment.endsAt : dto.endsAt ? new Date(dto.endsAt) : null,
    });
    return this.experimentRepository.save(experiment);
  }

  async pause(id: string): Promise<Experiment> {
    return this.update(id, { status: ExperimentStatus.PAUSED });
  }

  async complete(id: string): Promise<Experiment> {
    return this.update(id, { status: ExperimentStatus.COMPLETED });
  }

  async assignVariant(customerId: string, method: string, segment = method.toUpperCase()): Promise<AssignmentResult> {
    const cacheKey = `experiment:active:${customerId}:${method.toUpperCase()}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as AssignmentResult;
    }

    const experiment = await this.findActiveExperiment(method);
    if (!experiment) {
      const empty = { experimentId: null, variant: null, treatmentConfig: null };
      await this.redis.set(cacheKey, JSON.stringify(empty), 'EX', 60);
      return empty;
    }

    let assignment = await this.assignmentRepository.findOne({
      where: { experimentId: experiment.id, customerId },
    });

    if (!assignment) {
      assignment = await this.assignmentRepository.save(
        this.assignmentRepository.create({
          experimentId: experiment.id,
          customerId,
          segment,
          variant: this.pickVariant(experiment, customerId),
        }),
      );
    }

    const result: AssignmentResult = {
      experimentId: experiment.id,
      variant: assignment.variant,
      treatmentConfig: assignment.variant === ExperimentVariant.TREATMENT ? experiment.treatmentConfig : null,
    };
    await this.redis.set(cacheKey, JSON.stringify(result), 'EX', 3600);
    this.logger.log(`Assigned customer ${customerId} to experiment ${experiment.id} variant=${assignment.variant}`);
    return result;
  }

  async getResults(id: string): Promise<Record<string, unknown>> {
    const experiment = await this.findOne(id);
    const outcomes = await this.outcomeRepository.find({ where: { experimentId: id } });
    const variants = [ExperimentVariant.CONTROL, ExperimentVariant.TREATMENT];
    const byVariant = Object.fromEntries(
      variants.map((variant) => {
        const rows = outcomes.filter((outcome) => outcome.variant === variant);
        const successCount = rows.filter((outcome) => outcome.finalStatus === 'SUCCESS').length;
        const averageLatencyMs =
          rows.length === 0 ? 0 : Math.round(rows.reduce((sum, outcome) => sum + outcome.totalLatencyMs, 0) / rows.length);
        return [
          variant,
          {
            samples: rows.length,
            successCount,
            successRate: rows.length === 0 ? 0 : Number((successCount / rows.length).toFixed(4)),
            averageLatencyMs,
          },
        ];
      }),
    );

    return { experiment, results: byVariant };
  }

  private async findActiveExperiment(method: string): Promise<Experiment | null> {
    const now = new Date();
    const active = await this.experimentRepository.find({
      where: [
        { status: ExperimentStatus.ACTIVE, startsAt: LessThanOrEqual(now), endsAt: MoreThanOrEqual(now) },
        { status: ExperimentStatus.ACTIVE, startsAt: LessThanOrEqual(now), endsAt: IsNull() },
      ],
      order: { createdAt: 'DESC' },
    });

    return active.find((experiment) => experiment.targetMethods.includes(method.toUpperCase())) ?? null;
  }

  private pickVariant(experiment: Experiment, customerId: string): ExperimentVariant {
    const hash = createHash('sha256').update(`${experiment.id}:${customerId}`).digest('hex');
    const bucket = parseInt(hash.slice(0, 8), 16) / 0xffffffff;
    const totalWeight = experiment.controlWeight + experiment.treatmentWeight || 1;
    return bucket < experiment.controlWeight / totalWeight ? ExperimentVariant.CONTROL : ExperimentVariant.TREATMENT;
  }
}
