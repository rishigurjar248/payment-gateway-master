import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, Repository } from 'typeorm';
import { GatewaySimulatorService } from '../../gateways/gateway-simulator.service';
import { OutboxService } from '../../outbox/outbox.service';
import { PaymentAttempt } from '../../payments/entities/payment-attempt.entity';
import { Payment, PaymentStatus } from '../../payments/entities/payment.entity';
import { RabbitmqService, RABBITMQ_QUEUES, RABBITMQ_ROUTING_KEYS } from '../../rabbitmq/rabbitmq.service';

interface VerificationMessage {
  paymentId: string;
  gatewayName: string | null;
  gatewayTxnId?: string | null;
}

@Injectable()
export class PaymentVerifierWorkerService implements OnModuleInit {
  private readonly logger = new Logger(PaymentVerifierWorkerService.name);
  private polling = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly rabbitmq: RabbitmqService,
    private readonly simulator: GatewaySimulatorService,
    private readonly outboxService: OutboxService,
    private readonly config: ConfigService,
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(PaymentAttempt)
    private readonly attemptRepository: Repository<PaymentAttempt>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbitmq.consume(RABBITMQ_QUEUES.paymentVerify, async (message) => {
      await this.verify(this.rabbitmq.parseJsonMessage<VerificationMessage>(message));
    });
    this.logger.log('Payment verifier consumer started');
  }

  @Cron('*/30 * * * * *')
  async pollStalePendingPayments(): Promise<void> {
    if (this.polling) {
      return;
    }

    this.polling = true;
    try {
      const cutoff = new Date(Date.now() - 5 * 60 * 1000);
      const stalePayments = await this.paymentRepository.find({
        where: {
          status: PaymentStatus.PENDING_VERIFICATION,
          createdAt: LessThan(cutoff),
        },
        take: 20,
      });

      for (const payment of stalePayments) {
        await this.verify({
          paymentId: payment.id,
          gatewayName: payment.finalGateway ?? null,
          gatewayTxnId: null,
        });
      }
    } finally {
      this.polling = false;
    }
  }

  private async verify(message: VerificationMessage): Promise<void> {
    const payment = await this.paymentRepository.findOne({ where: { id: message.paymentId } });
    if (!payment || payment.status !== PaymentStatus.PENDING_VERIFICATION) {
      return;
    }

    const gatewayName = message.gatewayName ?? payment.finalGateway;
    if (!gatewayName) {
      await this.markVerified(payment.id, PaymentStatus.FAILED, null, message.gatewayTxnId ?? null);
      return;
    }

    const gatewayTxnId = message.gatewayTxnId ?? (await this.findGatewayTxnId(payment.id)) ?? payment.id;
    const status = await this.simulator.checkStatus(gatewayName, gatewayTxnId);

    if (status === 'PENDING') {
      await this.rabbitmq.publish(
        this.exchangeForVerification(),
        RABBITMQ_ROUTING_KEYS.paymentVerifyDelay,
        {
          paymentId: payment.id,
          gatewayName,
          gatewayTxnId,
        },
      );
      return;
    }

    await this.markVerified(
      payment.id,
      status === 'SETTLED' ? PaymentStatus.SUCCESS : PaymentStatus.FAILED,
      gatewayName,
      gatewayTxnId,
    );
  }

  private async markVerified(
    paymentId: string,
    status: PaymentStatus.SUCCESS | PaymentStatus.FAILED,
    finalGateway: string | null,
    gatewayTxnId: string | null,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.update(Payment, paymentId, {
        status,
        finalGateway,
        verifiedAt: new Date(),
      });
      await this.outboxService.createPaymentVerified(manager, {
        paymentId,
        status,
        finalGateway,
        gatewayTxnId,
      });
    });
  }

  private async findGatewayTxnId(paymentId: string): Promise<string | null> {
    const attempt = await this.attemptRepository.findOne({
      where: { paymentId },
      order: { attemptNumber: 'DESC' },
    });
    const responsePayload = attempt?.responsePayload as { gatewayTxnId?: unknown } | null | undefined;
    return typeof responsePayload?.gatewayTxnId === 'string' ? responsePayload.gatewayTxnId : null;
  }

  private exchangeForVerification(): string {
    return this.config.getOrThrow<string>('rabbitmq.verificationExchange');
  }
}
