import { IsArray, IsDateString, IsNumber, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateExperimentDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  controlWeight: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  treatmentWeight: number;

  @IsObject()
  treatmentConfig: Record<string, unknown>;

  @IsArray()
  @IsString({ each: true })
  targetMethods: string[];

  @IsOptional()
  @IsObject()
  guardrailConfig?: Record<string, unknown>;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;
}
