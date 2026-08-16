import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { GatewayMetric } from '../metrics/entities/gateway-metric.entity';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [GatewayMetric],
  migrations: ['src/database/migrations/*{.ts,.js}'],
  migrationsTableName: 'metrics_service_migrations',
  synchronize: false,
});
