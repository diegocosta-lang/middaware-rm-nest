import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response, NextFunction } from 'express';
import { extractApiKey } from '../auth/extract-api-key';
import { safeEqual } from '../auth/safe-equal';

@Injectable()
export class ProxyAuthMiddleware implements NestMiddleware {
  private readonly logger = new Logger('ProxyAuth');

  constructor(private readonly config: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const expected = this.config.get<string>('apiKey') || '';
    if (!expected) {
      return res.status(500).json({ error: 'API_KEY não configurada no servidor' });
    }

    const provided = extractApiKey(req);
    if (!provided) {
      this.logger.warn(`BLOQUEANDO sem apikey: ${req.method} ${req.originalUrl}`);
      return res.status(401).json({
        error:
          'API_KEY é obrigatória. Envie via header X-API-Key ou Authorization: Bearer <apikey>',
      });
    }
    if (!safeEqual(provided, expected)) {
      this.logger.warn(`BLOQUEANDO apikey inválida: ${req.method} ${req.originalUrl}`);
      return res.status(401).json({ error: 'API_KEY inválida' });
    }
    next();
  }
}
