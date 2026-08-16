import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ExperimentAssignment } from './experiment-assignment.entity';
import { ExperimentOutcome } from './experiment-outcome.entity';

export enum ExperimentStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
}

@Entity({ name: 'experiments', schema: 'experiments' })
export class Experiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', default: ExperimentStatus.DRAFT })
  status: ExperimentStatus;

  @Column({ name: 'control_weight', type: 'double precision' })
  controlWeight: number;

  @Column({ name: 'treatment_weight', type: 'double precision' })
  treatmentWeight: number;

  @Column({ name: 'treatment_config', type: 'jsonb' })
  treatmentConfig: Record<string, unknown>;

  @Column({ name: 'target_methods', type: 'jsonb' })
  targetMethods: string[];

  @Column({ name: 'guardrail_config', type: 'jsonb', nullable: true })
  guardrailConfig?: Record<string, unknown> | null;

  @Column({ name: 'starts_at', type: 'timestamptz', nullable: true })
  startsAt?: Date | null;

  @Column({ name: 'ends_at', type: 'timestamptz', nullable: true })
  endsAt?: Date | null;

  @OneToMany(() => ExperimentAssignment, (assignment) => assignment.experiment)
  assignments: ExperimentAssignment[];

  @OneToMany(() => ExperimentOutcome, (outcome) => outcome.experiment)
  outcomes: ExperimentOutcome[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
