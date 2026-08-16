import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration';
import validationSchema from './config/validation.schema';
import { AppController } from './app.controller';
import { ResponseSerializationInterceptor } from './common/interceptors/response-serialization.interceptor';
import { GatewayMetric } from './metrics/entities/gateway-metric.entity';
import { KafkaModule } from './kafka/kafka.module';
import { MetricsModule } from './metrics/metrics.module';
import { RedisModule } from './redis/redis.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('database.url'),
        entities: [GatewayMetric],
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
        migrationsTableName: 'metrics_service_migrations',
        synchronize: false,
        migrationsRun: true,
      }),
    }),
    ScheduleModule.forRoot(),
    RedisModule,
    KafkaModule,
    MetricsModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseSerializationInterceptor,
    },
  ],
})
export class AppModule {}
