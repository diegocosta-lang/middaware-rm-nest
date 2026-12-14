import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response, NextFunction } from 'express';
import { createProxyMiddleware, Options } from 'http-proxy-middleware';
import type { ClientRequest } from 'http';

@Injectable()
export class RmProxyMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Proxy');
  private readonly proxy;

  constructor(private readonly config: ConfigService) {
    const target = this.config.get<string>('rm.baseUrl');
    const user = this.config.get<string>('rm.user') || '';
    const pass = this.config.get<string>('rm.pass') || '';

    const options: Options = {
      target,
      changeOrigin: true,
      secure: false,
      on: {
        proxyReq: (proxyReq: ClientRequest, req: Request) => {
          if (user) {
            const token = Buffer.from(`${user}:${pass}`).toString('base64');
            proxyReq.setHeader('Authorization', `Basic ${token}`);
          }
          proxyReq.removeHeader('x-api-key');

          // Reenvia body já parseado pelo Express
          const body = (req as Request & { body?: unknown }).body;
          if (body !== undefined && body !== null && req.method !== 'GET' && req.method !== 'HEAD') {
            const payload =
              Buffer.isBuffer(body)
                ? body
                : typeof body === 'string'
                  ? Buffer.from(body)
                  : Buffer.from(JSON.stringify(body));
            proxyReq.setHeader('Content-Length', Buffer.byteLength(payload));
            proxyReq.write(payload);
          }

          this.logger.log(
            `${req.method} ${req.originalUrl} -> ${target}${req.originalUrl}`,
          );
        },
        error: (err, _req, res) => {
          this.logger.error(`Erro no proxy: ${err.message}`);
          const response = res as Response;
          if (!response.headersSent) {
            response.status(502).json({
              status: 'error',
              error: 'Erro ao conectar com o servidor RM',
            });
          }
        },
      },
    };

    this.proxy = createProxyMiddleware(options);
  }

  use(req: Request, res: Response, next: NextFunction) {
    return this.proxy(req, res, next);
  }
}
