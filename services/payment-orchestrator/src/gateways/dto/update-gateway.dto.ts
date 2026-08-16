import { IsArray, IsBoolean, IsInt, IsNumber, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdateGatewayDto {
  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  successRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  baseLatencyMs?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedMethods?: string[];

  @IsOptional()
  @IsObject()
  methodAffinity?: Record<string, number>;

  @IsOptional()
  @IsObject()
  bankAffinity?: Record<string, number>;

  @IsOptional()
  @IsObject()
  amountTiers?: Record<string, number>;

  @IsOptional()
  @IsObject()
  timePenalties?: Record<string, number>;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
