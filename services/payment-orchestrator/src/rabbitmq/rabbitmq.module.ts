import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RABBITMQ_CONNECTION } from './rabbitmq.constants';
import { RabbitmqService } from './rabbitmq.service';

@Global()
@Module({
  providers: [
    {
      provide: RABBITMQ_CONNECTION,
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => connectWithRetry(config.getOrThrow<string>('rabbitmq.url')),
    },
    RabbitmqService,
  ],
  exports: [RABBITMQ_CONNECTION, RabbitmqService],
})
export class RabbitmqModule {}

async function connectWithRetry(url: string): Promise<amqp.ChannelModel> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 10; attempt += 1) {
    try {
      return await amqp.connect(url);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }

  throw lastError;
}
