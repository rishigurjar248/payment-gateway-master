import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Experiment } from './experiment.entity';

@Entity({ name: 'experiment_outcomes', schema: 'experiments' })
@Index(['experimentId', 'paymentId'], { unique: true })
export class ExperimentOutcome {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'experiment_id', type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => Experiment, (experiment) => experiment.outcomes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experiment_id' })
  experiment: Experiment;

  @Column({ name: 'payment_id', type: 'uuid' })
  paymentId: string;

  @Column({ name: 'merchant_id' })
  merchantId: string;

  @Column({ name: 'customer_id' })
  customerId: string;

  @Column()
  variant: string;

  @Column({ name: 'final_status' })
  finalStatus: string;

  @Column({ name: 'final_gateway', type: 'varchar', nullable: true })
  finalGateway?: string | null;

  @Column({ name: 'total_attempts', type: 'integer' })
  totalAttempts: number;

  @Column({ name: 'total_latency_ms', type: 'integer' })
  totalLatencyMs: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
