import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded, raw, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

  // Rejeita cedo por Content-Length (qualquer Content-Type, inclusive proxy)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const cl = req.headers['content-length'];
    if (cl) {
      const n = Number.parseInt(String(cl), 10);
      if (!Number.isNaN(n) && n > 2 * 1024 * 1024) {
        return res.status(413).json({
          status: 'error',
          error: 'Body excede o limite de 2MB',
        });
      }
    }
    next();
  });

  // Limites nos parsers (SOAP/ASO típico << 2mb)
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.use(
    raw({
      type: ['application/xml', 'text/xml', 'application/*+xml'],
      limit: '2mb',
    }),
  );
  // Demais Content-Types (proxy) também limitados a 2MB
  app.use(raw({ type: () => true, limit: '2mb' }));

  const config = app.get(ConfigService);
  const port = config.get<number>('port') || 8080;
  await app.listen(port, '0.0.0.0');
  console.log(`Middleware Nest rodando em http://0.0.0.0:${port}`);
}
bootstrap();
