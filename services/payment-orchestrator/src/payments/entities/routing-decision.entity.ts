import { Column, CreateDateColumn, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Payment } from './payment.entity';

@Entity({ name: 'routing_decisions' })
export class RoutingDecision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'payment_id', type: 'uuid', unique: true })
  paymentId: string;

  @OneToOne(() => Payment, (payment) => payment.routingDecision, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'payment_id' })
  payment: Payment;

  @Column({ name: 'ranked_gateways', type: 'jsonb' })
  rankedGateways: string[];

  @Column({ name: 'selected_gateway', type: 'varchar', nullable: true })
  selectedGateway?: string | null;

  @Column({ type: 'jsonb' })
  scores: Record<string, unknown>;

  @Column({ type: 'varchar', nullable: true })
  reason?: string | null;

  @Column({ name: 'experiment_id', type: 'uuid', nullable: true })
  experimentId?: string | null;

  @Column({ type: 'varchar', nullable: true })
  variant?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
