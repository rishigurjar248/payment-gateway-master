import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class UpdateRetryPolicyDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  maxAttempts?: number;

  @IsOptional()
  @IsInt()
  @Min(100)
  latencyBudgetMs?: number;

  @IsOptional()
  @IsBoolean()
  retryOnTimeout?: boolean;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
