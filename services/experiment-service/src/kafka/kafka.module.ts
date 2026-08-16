import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka } from 'kafkajs';
import { KAFKA_CLIENT } from './kafka.constants';

@Global()
@Module({
  providers: [
    {
      provide: KAFKA_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Kafka({
          clientId: config.getOrThrow<string>('kafka.clientId'),
          brokers: [config.getOrThrow<string>('kafka.broker')],
        }),
    },
  ],
  exports: [KAFKA_CLIENT],
})
export class KafkaModule {}
