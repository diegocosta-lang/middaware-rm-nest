import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  ambienteSensedia,
  descricaoAmbienteSwagger,
} from './sensedia/sensedia-ambiente';

export function setupSwagger(app: INestApplication) {
  const cfg = app.get(ConfigService);
  const ambiente = descricaoAmbienteSwagger(
    ambienteSensedia(cfg.get<string>('sensedia.baseUrl')),
    cfg.get<string>('asoBackend') || 'soap',
    ambienteSensedia(cfg.get<string>('sensedia.alya.baseUrl')),
  );
  const config = new DocumentBuilder()
    .setTitle('middleware-aso-rm')
    .setVersion('1.0.0')
    .setDescription(ambiente)
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-API-Key' }, 'apiKey')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  const sensedia =
    cfg.get<string>('asoBackend')?.trim().toLowerCase() === 'sensedia';
  for (const [path, item] of Object.entries(document.paths)) {
    const params = item.post?.parameters;
    if (!params || !item.post) continue;
    if (!sensedia && path.endsWith('/aso/consultas-exames')) {
      item.post.parameters = params.filter(
        (p) => !('name' in p && p.name === 'empresa'),
      );
      continue;
    }
    // Swagger UI seleciona o primeiro valor de um enum obrigatório.
    // A opção vazia inicial é inválida e exige uma escolha no formulário.
    for (const p of params) {
      if (
        'name' in p &&
        p.name === 'empresa' &&
        p.schema &&
        'enum' in p.schema
      ) {
        p.schema.enum?.unshift('');
        p.schema.minLength = 1;
      }
    }
  }
  SwaggerModule.setup('docs', app, document, {
    raw: false,
    useGlobalPrefix: true,
  });
}
