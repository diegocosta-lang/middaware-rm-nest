import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class ProxyAuthMiddleware implements NestMiddleware {
  private readonly logger = new Logger('ProxyAuth');

  constructor(private readonly config: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const expected = this.config.get<string>('apiKey') || '';
    if (!expected) {
      return res.status(500).json({ error: 'API_KEY não configurada no servidor' });
    }

    const provided = this.extract(req);
    if (!provided) {
      this.logger.warn(`BLOQUEANDO sem apikey: ${req.method} ${req.path}`);
      return res.status(401).json({
        error:
          'Apikey é obrigatória. Envie via header X-API-Key, Authorization: Bearer <apikey> ou query ?apikey=',
      });
    }
    if (provided !== expected) {
      this.logger.warn(`BLOQUEANDO apikey inválida: ${req.method} ${req.path}`);
      return res.status(401).json({ error: 'API_KEY inválida' });
    }
    next();
  }

  private extract(req: Request): string {
    const h = req.header('x-api-key');
    if (h) return h;
    const auth = req.header('authorization') || '';
    const parts = auth.split(' ');
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') return parts[1];
    const q = req.query?.apikey;
    return typeof q === 'string' ? q : '';
  }
}
