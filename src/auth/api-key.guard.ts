import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const expected = this.config.get<string>('apiKey') || '';
    if (!expected) {
      throw new InternalServerErrorException('API_KEY não configurada no servidor');
    }

    const provided = this.extractApiKey(req);
    if (!provided) {
      throw new UnauthorizedException(
        'API_KEY fixa é obrigatória. Envie via header X-API-Key, Authorization: Bearer <apikey> ou query ?apikey=',
      );
    }
    if (provided !== expected) {
      throw new UnauthorizedException('API_KEY inválida');
    }
    return true;
  }

  private extractApiKey(req: Request): string {
    const header = req.header('x-api-key');
    if (header) return header;

    const auth = req.header('authorization') || '';
    const parts = auth.split(' ');
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
      return parts[1];
    }

    const q = req.query?.apikey;
    if (typeof q === 'string') return q;
    return '';
  }
}
