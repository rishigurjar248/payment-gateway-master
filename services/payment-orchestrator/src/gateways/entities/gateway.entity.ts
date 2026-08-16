import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'gateways' })
export class Gateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ name: 'display_name' })
  displayName: string;

  @Column({ name: 'success_rate', type: 'double precision' })
  successRate: number;

  @Column({ name: 'base_latency_ms', type: 'integer' })
  baseLatencyMs: number;

  @Column({ name: 'supported_methods', type: 'jsonb' })
  supportedMethods: string[];

  @Column({ name: 'method_affinity', type: 'jsonb' })
  methodAffinity: Record<string, number>;

  @Column({ name: 'bank_affinity', type: 'jsonb' })
  bankAffinity: Record<string, number>;

  @Column({ name: 'amount_tiers', type: 'jsonb' })
  amountTiers: Record<string, number>;

  @Column({ name: 'time_penalties', type: 'jsonb' })
  timePenalties: Record<string, number>;

  @Column({ default: true })
  enabled: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
