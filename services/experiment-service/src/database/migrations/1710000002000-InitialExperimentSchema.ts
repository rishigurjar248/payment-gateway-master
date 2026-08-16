import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialExperimentSchema1710000002000 implements MigrationInterface {
  name = 'InitialExperimentSchema1710000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query('CREATE SCHEMA IF NOT EXISTS experiments');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS experiments.experiments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        name varchar NOT NULL,
        status varchar NOT NULL DEFAULT 'DRAFT',
        control_weight double precision NOT NULL,
        treatment_weight double precision NOT NULL,
        treatment_config jsonb NOT NULL,
        target_methods jsonb NOT NULL,
        guardrail_config jsonb NULL,
        starts_at timestamptz NULL,
        ends_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS experiments.experiment_assignments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        experiment_id uuid NOT NULL REFERENCES experiments.experiments(id) ON DELETE CASCADE,
        customer_id varchar NOT NULL,
        variant varchar NOT NULL,
        segment varchar NULL,
        assigned_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_experiment_assignments_customer UNIQUE (experiment_id, customer_id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS experiments.experiment_outcomes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        experiment_id uuid NOT NULL REFERENCES experiments.experiments(id) ON DELETE CASCADE,
        payment_id uuid NOT NULL,
        merchant_id varchar NOT NULL,
        customer_id varchar NOT NULL,
        variant varchar NOT NULL,
        final_status varchar NOT NULL,
        final_gateway varchar NULL,
        total_attempts integer NOT NULL,
        total_latency_ms integer NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_experiment_outcomes_payment UNIQUE (experiment_id, payment_id)
      )
    `);
    await queryRunner.query('CREATE INDEX IF NOT EXISTS idx_experiments_status ON experiments.experiments(status)');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS idx_experiment_outcomes_experiment ON experiments.experiment_outcomes(experiment_id)');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS experiments.experiment_outcomes');
    await queryRunner.query('DROP TABLE IF EXISTS experiments.experiment_assignments');
    await queryRunner.query('DROP TABLE IF EXISTS experiments.experiments');
  }
}
