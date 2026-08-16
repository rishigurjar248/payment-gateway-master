import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class InternalApiGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ header(name: string): string | undefined }>();
    const providedKey = request.header('x-internal-api-key');
    const expectedKey = this.config.getOrThrow<string>('internalApiKey');

    if (providedKey !== expectedKey) {
      throw new UnauthorizedException('Missing or invalid internal API key');
    }

    return true;
  }
}
