import { IsArray, IsDateString, IsEnum, IsNumber, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
import { ExperimentStatus } from '../entities/experiment.entity';

export class UpdateExperimentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(ExperimentStatus)
  status?: ExperimentStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  controlWeight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  treatmentWeight?: number;

  @IsOptional()
  @IsObject()
  treatmentConfig?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetMethods?: string[];

  @IsOptional()
  @IsObject()
  guardrailConfig?: Record<string, unknown> | null;

  @IsOptional()
  @IsDateString()
  startsAt?: string | null;

  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}
