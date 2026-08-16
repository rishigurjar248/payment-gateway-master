import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialMetricsSchema1710000001000 implements MigrationInterface {
  name = 'InitialMetricsSchema1710000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query('CREATE SCHEMA IF NOT EXISTS metrics');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS metrics.gateway_metrics (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        gateway_name varchar NOT NULL,
        payment_method varchar NOT NULL,
        bank varchar NULL,
        window_start timestamptz NOT NULL,
        window_size_seconds integer NOT NULL,
        success_count integer NOT NULL DEFAULT 0,
        failure_count integer NOT NULL DEFAULT 0,
        timeout_count integer NOT NULL DEFAULT 0,
        total_count integer NOT NULL DEFAULT 0,
        p50_latency_ms integer NULL,
        p95_latency_ms integer NULL,
        success_rate double precision NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_gateway_metrics_lookup
      ON metrics.gateway_metrics(gateway_name, payment_method, bank, window_start)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_gateway_metrics_window
      ON metrics.gateway_metrics(gateway_name, payment_method, window_size_seconds, window_start)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS metrics.gateway_metrics');
  }
}
