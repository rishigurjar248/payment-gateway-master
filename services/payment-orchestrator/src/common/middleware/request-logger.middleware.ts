import { Injectable, Logger, NestMiddleware } from '@nestjs/common';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestLoggerMiddleware.name);

  use(
    request: { method: string; originalUrl?: string; url: string },
    response: { on(event: 'finish', listener: () => void): void; statusCode: number },
    next: () => void,
  ): void {
    const startedAt = Date.now();
    response.on('finish', () => {
      const path = request.originalUrl ?? request.url;
      this.logger.log(`${request.method} ${path} ${response.statusCode} ${Date.now() - startedAt}ms`);
    });

    next();
  }
}
