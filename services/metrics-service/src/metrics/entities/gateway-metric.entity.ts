import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'gateway_metrics', schema: 'metrics' })
export class GatewayMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'gateway_name' })
  gatewayName: string;

  @Column({ name: 'payment_method' })
  paymentMethod: string;

  @Column({ type: 'varchar', nullable: true })
  bank?: string | null;

  @Column({ name: 'window_start', type: 'timestamptz' })
  windowStart: Date;

  @Column({ name: 'window_size_seconds', type: 'integer' })
  windowSizeSeconds: number;

  @Column({ name: 'success_count', type: 'integer', default: 0 })
  successCount: number;

  @Column({ name: 'failure_count', type: 'integer', default: 0 })
  failureCount: number;

  @Column({ name: 'timeout_count', type: 'integer', default: 0 })
  timeoutCount: number;

  @Column({ name: 'total_count', type: 'integer', default: 0 })
  totalCount: number;

  @Column({ name: 'p50_latency_ms', type: 'integer', nullable: true })
  p50LatencyMs?: number | null;

  @Column({ name: 'p95_latency_ms', type: 'integer', nullable: true })
  p95LatencyMs?: number | null;

  @Column({ name: 'success_rate', type: 'double precision', default: 0 })
  successRate: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
