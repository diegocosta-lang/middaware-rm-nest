import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded, raw } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

  // Limites reduzidos para mitigar DoS (SOAP/ASO típico << 2mb)
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.use(
    raw({
      type: ['application/xml', 'text/xml', 'application/*+xml'],
      limit: '2mb',
    }),
  );

  const config = app.get(ConfigService);
  const port = config.get<number>('port') || 8080;
  await app.listen(port, '0.0.0.0');
  console.log(`Middleware Nest rodando em http://0.0.0.0:${port}`);
}
bootstrap();
