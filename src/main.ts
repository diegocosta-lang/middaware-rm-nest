import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded, raw } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Body parser com limite alto (proxy/ASO com payloads grandes)
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));
  // raw para XML/SOAP no proxy (Content-Type text/xml)
  app.use(
    raw({
      type: ['application/xml', 'text/xml', 'application/*+xml'],
      limit: '50mb',
    }),
  );

  const config = app.get(ConfigService);
  const port = config.get<number>('port') || 8080;
  await app.listen(port, '0.0.0.0');
  console.log(`Middleware Nest rodando em http://0.0.0.0:${port}`);
  console.log(`RM Base URL: ${config.get('rm.baseUrl')}`);
}
bootstrap();
