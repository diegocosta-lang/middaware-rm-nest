import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { extractApiKey } from './extract-api-key';
import { safeEqual } from './safe-equal';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly logger = new Logger('ApiKey');

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const expected = this.config.get<string>('apiKey') || '';
    if (!expected) {
      throw new InternalServerErrorException(
        'API_KEY não configurada no servidor',
      );
    }

    const provided = extractApiKey(req);
    if (!provided) {
      this.logger.warn(`401 sem API_KEY: ${req.method} ${req.originalUrl}`);
      throw new UnauthorizedException(
        'API_KEY é obrigatória. Envie via header X-API-Key ou Authorization: Bearer <apikey>',
      );
    }
    if (!safeEqual(provided, expected)) {
      this.logger.warn(
        `401 API_KEY inválida: ${req.method} ${req.originalUrl}`,
      );
      throw new UnauthorizedException('API_KEY inválida');
    }
    return true;
  }
}
