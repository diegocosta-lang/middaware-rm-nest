import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response, NextFunction } from 'express';
import { createProxyMiddleware, Options } from 'http-proxy-middleware';
import type { ClientRequest } from 'http';
import { APP_GLOBAL_PREFIX } from '../app.constants';

/** Prefixos HTTP permitidos no proxy para o RM (evita gateway aberto). */
const DEFAULT_ALLOWED = [
  '/wsDataServer',
  '/wsProcess',
  '/TOTVSBusinessConnect',
];

@Injectable()
export class RmProxyMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Proxy');
  private readonly proxy?: ReturnType<typeof createProxyMiddleware>;
  private readonly allowedPrefixes: string[];

  constructor(private readonly config: ConfigService) {
    const target = this.config.get<string>('rm.baseUrl')?.trim();
    const user = this.config.get<string>('rm.user') || '';
    const pass = this.config.get<string>('rm.pass') || '';
    const configured = this.config.get<string[]>('proxyAllowedPrefixes');
    this.allowedPrefixes =
      configured && configured.length > 0 ? configured : DEFAULT_ALLOWED;

    if (!target) {
      this.logger.warn('Proxy RM desativado por falta de RM_BASE_URL');
      return;
    }
    const useTlsVerify = target.toLowerCase().startsWith('https://');

    const options: Options = {
      target,
      changeOrigin: true,
      secure: useTlsVerify,
      on: {
        proxyReq: (proxyReq: ClientRequest, req: Request) => {
          if (user) {
            const token = Buffer.from(`${user}:${pass}`).toString('base64');
            proxyReq.setHeader('Authorization', `Basic ${token}`);
          }
          proxyReq.removeHeader('x-api-key');
          proxyReq.removeHeader('cookie');

          const body = (req as Request & { body?: unknown }).body;
          if (
            body !== undefined &&
            body !== null &&
            req.method !== 'GET' &&
            req.method !== 'HEAD'
          ) {
            const payload = Buffer.isBuffer(body)
              ? body
              : typeof body === 'string'
                ? Buffer.from(body)
                : Buffer.from(JSON.stringify(body));
            proxyReq.setHeader('Content-Length', Buffer.byteLength(payload));
            proxyReq.write(payload);
          }

          this.logger.log(`${req.method} ${req.path} -> RM`);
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
    // Remove o prefixo global (/middleware-aso-rm) antes de encaminhar ao RM.
    const base = `/${APP_GLOBAL_PREFIX}`;
    const original = req.originalUrl || req.url || '/';
    if (
      original === base ||
      original.startsWith(`${base}/`) ||
      original.startsWith(`${base}?`)
    ) {
      const rest = original.slice(base.length);
      req.url = rest.startsWith('/') ? rest : `/${rest}`;
    }
    const path = req.url.split('?')[0] || '/';
    const allowed = this.allowedPrefixes.some((prefix) => {
      const p = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
      return path === p || path.startsWith(`${p}/`);
    });

    if (!allowed) {
      this.logger.warn(
        `BLOQUEANDO path fora da allowlist: ${req.method} ${path}`,
      );
      return res.status(403).json({
        status: 'error',
        error: 'Path não permitido no proxy do middaware',
      });
    }

    const method = (req.method || 'GET').toUpperCase();
    if (
      !['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(
        method,
      )
    ) {
      return res
        .status(405)
        .json({ status: 'error', error: 'Método não permitido' });
    }

    if (!this.proxy) {
      return res
        .status(503)
        .json({ status: 'error', error: 'Proxy RM indisponível' });
    }
    return this.proxy(req, res, next);
  }
}
