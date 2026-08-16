import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialPaymentSchema1710000000000 implements MigrationInterface {
  name = 'InitialPaymentSchema1710000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS gateways (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        name varchar NOT NULL UNIQUE,
        display_name varchar NOT NULL,
        success_rate double precision NOT NULL,
        base_latency_ms integer NOT NULL,
        supported_methods jsonb NOT NULL,
        method_affinity jsonb NOT NULL,
        bank_affinity jsonb NOT NULL,
        amount_tiers jsonb NOT NULL,
        time_penalties jsonb NOT NULL,
        enabled boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS retry_policies (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        merchant_id varchar NOT NULL UNIQUE,
        max_attempts integer NOT NULL,
        latency_budget_ms integer NOT NULL,
        retry_on_timeout boolean NOT NULL DEFAULT false,
        enabled boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        merchant_id varchar NOT NULL,
        customer_id varchar NOT NULL,
        amount_minor integer NOT NULL,
        payment_method varchar NOT NULL,
        instrument jsonb NOT NULL,
        status varchar NOT NULL,
        final_gateway varchar NULL,
        experiment_id uuid NULL,
        variant varchar NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS payment_attempts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
        gateway_name varchar NOT NULL,
        attempt_number integer NOT NULL,
        status varchar NOT NULL,
        error_code varchar NULL,
        error_type varchar NULL,
        latency_ms integer NOT NULL,
        request_payload jsonb NULL,
        response_payload jsonb NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS routing_decisions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        payment_id uuid NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
        ranked_gateways jsonb NOT NULL,
        selected_gateway varchar NULL,
        scores jsonb NOT NULL,
        reason varchar NULL,
        experiment_id uuid NULL,
        variant varchar NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS outbox_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        aggregate_type varchar NOT NULL,
        aggregate_id varchar NOT NULL,
        event_type varchar NOT NULL,
        payload jsonb NOT NULL,
        destination_exchange varchar NOT NULL,
        routing_key varchar NOT NULL,
        status varchar NOT NULL DEFAULT 'PENDING',
        attempts integer NOT NULL DEFAULT 0,
        next_attempt_at timestamptz NULL,
        published_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX IF NOT EXISTS idx_payment_attempts_payment_id ON payment_attempts(payment_id)');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS idx_outbox_events_status_next_attempt ON outbox_events(status, next_attempt_at)');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS outbox_events');
    await queryRunner.query('DROP TABLE IF EXISTS routing_decisions');
    await queryRunner.query('DROP TABLE IF EXISTS payment_attempts');
    await queryRunner.query('DROP TABLE IF EXISTS payments');
    await queryRunner.query('DROP TABLE IF EXISTS retry_policies');
    await queryRunner.query('DROP TABLE IF EXISTS gateways');
  }
}
