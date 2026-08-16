import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Experiment } from './experiment.entity';

export enum ExperimentVariant {
  CONTROL = 'CONTROL',
  TREATMENT = 'TREATMENT',
}

@Entity({ name: 'experiment_assignments', schema: 'experiments' })
@Index(['experimentId', 'customerId'], { unique: true })
export class ExperimentAssignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'experiment_id', type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => Experiment, (experiment) => experiment.assignments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experiment_id' })
  experiment: Experiment;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column({ type: 'varchar' })
  variant: ExperimentVariant;

  @Column({ type: 'varchar', nullable: true })
  segment?: string | null;

  @CreateDateColumn({ name: 'assigned_at' })
  assignedAt: Date;
}
