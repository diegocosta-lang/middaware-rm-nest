import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok', service: 'middaware-rm-nest' };
  }

  @Get()
  info() {
    return {
      service: 'middaware-rm-nest',
      version: '1.0.0',
      description: 'Middleware NestJS: proxy RM + ASO (consulta + exames)',
      note: 'Autenticação por X-API-Key ou Bearer. Sem banco de dados.',
    };
  }
}
