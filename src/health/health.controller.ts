import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Controller()
export class HealthController {
  constructor(private readonly config: ConfigService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'totvs-middleware-nest' };
  }

  @Get()
  info() {
    return {
      service: 'totvs-middleware-nest',
      version: '1.0.0',
      description: 'Middleware NestJS: proxy RM + ASO (consulta + exames)',
      rm_base_url: this.config.get<string>('rm.baseUrl'),
      note: 'Autenticação por X-API-Key. Sem banco de dados.',
    };
  }
}
