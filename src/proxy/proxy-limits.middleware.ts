import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2MB
const WINDOW_MS = 60_000;
const MAX_REQ_PER_WINDOW = 120;

type Bucket = { count: number; resetAt: number };

@Injectable()
export class ProxyLimitsMiddleware implements NestMiddleware {
  private readonly logger = new Logger('ProxyLimits');
  private readonly buckets = new Map<string, Bucket>();

  use(req: Request, res: Response, next: NextFunction) {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!this.allow(ip)) {
      this.logger.warn(`RATE LIMIT proxy: ${req.method} ${req.originalUrl} ip=${ip}`);
      return res.status(429).json({
        status: 'error',
        error: 'Muitas requisições. Tente novamente em breve.',
      });
    }

    const cl = req.headers['content-length'];
    if (cl) {
      const n = Number.parseInt(String(cl), 10);
      if (!Number.isNaN(n) && n > MAX_BODY_BYTES) {
        return res.status(413).json({
          status: 'error',
          error: 'Body excede o limite de 2MB',
        });
      }
    }

    // Conta bytes do stream quando não há Content-Length (chunked)
    if (['POST', 'PUT', 'PATCH'].includes((req.method || '').toUpperCase())) {
      let received = 0;
      req.on('data', (chunk: Buffer | string) => {
        received += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk);
        if (received > MAX_BODY_BYTES) {
          this.logger.warn(`BODY LIMIT proxy: ${req.method} ${req.originalUrl}`);
          req.destroy();
          if (!res.headersSent) {
            res.status(413).json({
              status: 'error',
              error: 'Body excede o limite de 2MB',
            });
          }
        }
      });
    }

    next();
  }

  private allow(key: string): boolean {
    const now = Date.now();
    let b = this.buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + WINDOW_MS };
      this.buckets.set(key, b);
    }
    b.count += 1;
    // limpeza ocasional
    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets) {
        if (now >= v.resetAt) this.buckets.delete(k);
      }
    }
    return b.count <= MAX_REQ_PER_WINDOW;
  }
}
