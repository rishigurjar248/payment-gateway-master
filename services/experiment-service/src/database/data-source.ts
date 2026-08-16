import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { ExperimentAssignment } from '../experiments/entities/experiment-assignment.entity';
import { ExperimentOutcome } from '../experiments/entities/experiment-outcome.entity';
import { Experiment } from '../experiments/entities/experiment.entity';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [Experiment, ExperimentAssignment, ExperimentOutcome],
  migrations: ['src/database/migrations/*{.ts,.js}'],
  migrationsTableName: 'experiment_service_migrations',
  synchronize: false,
});
