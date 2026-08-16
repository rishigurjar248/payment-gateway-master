import { IsEnum, IsInt, IsObject, IsString, Min } from 'class-validator';
import { PaymentMethod } from '../entities/payment.entity';

export class CreatePaymentDto {
  @IsString()
  merchantId: string;

  @IsString()
  customerId: string;

  @IsInt()
  @Min(1)
  amountMinor: number;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsObject()
  instrument: Record<string, unknown>;
}
