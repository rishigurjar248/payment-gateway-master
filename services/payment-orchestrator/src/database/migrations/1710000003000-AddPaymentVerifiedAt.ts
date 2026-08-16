import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPaymentVerifiedAt1710000003000 implements MigrationInterface {
  name = 'AddPaymentVerifiedAt1710000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE payments ADD COLUMN IF NOT EXISTS verified_at timestamptz NULL');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE payments DROP COLUMN IF EXISTS verified_at');
  }
}
