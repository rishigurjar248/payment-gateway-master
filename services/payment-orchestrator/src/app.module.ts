import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration';
import validationSchema from './config/validation.schema';
import { AppController } from './app.controller';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseSerializationInterceptor } from './common/interceptors/response-serialization.interceptor';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware';
import { RedisModule } from './redis/redis.module';
import { KafkaModule } from './kafka/kafka.module';
import { RabbitmqModule } from './rabbitmq/rabbitmq.module';
import { CircuitBreakerModule } from './circuit-breaker/circuit-breaker.module';
import { GatewaysModule } from './gateways/gateways.module';
import { Payment } from './payments/entities/payment.entity';
import { PaymentAttempt } from './payments/entities/payment-attempt.entity';
import { RoutingDecision } from './payments/entities/routing-decision.entity';
import { Gateway } from './gateways/entities/gateway.entity';
import { RetryPolicy } from './retry-policies/entities/retry-policy.entity';
import { OutboxEvent } from './outbox/entities/outbox-event.entity';
import { PaymentsModule } from './payments/payments.module';
import { RetryPoliciesModule } from './retry-policies/retry-policies.module';
import { ScoringModule } from './scoring/scoring.module';
import { OutboxModule } from './outbox/outbox.module';
import { WorkersModule } from './workers/workers.module';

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
        schema: config.getOrThrow<string>('database.schema'),
        entities: [Payment, PaymentAttempt, RoutingDecision, Gateway, RetryPolicy, OutboxEvent],
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
        migrationsTableName: 'payment_orchestrator_migrations',
        synchronize: false,
        migrationsRun: true,
      }),
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    ScheduleModule.forRoot(),
    RedisModule,
    KafkaModule,
    RabbitmqModule,
    OutboxModule,
    GatewaysModule,
    RetryPoliciesModule,
    ScoringModule,
    CircuitBreakerModule,
    PaymentsModule,
    WorkersModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseSerializationInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
  }
}
