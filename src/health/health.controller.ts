import { Controller, Get } from '@nestjs/common';
import { APP_NAME } from '../app.constants';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok', service: APP_NAME };
  }

  @Get()
  info() {
    return {
      service: APP_NAME,
      version: '1.0.0',
      description: 'Middleware NestJS: proxy RM + ASO (consulta + exames)',
      note: 'Autenticação por X-API-Key ou Bearer. Sem banco de dados.',
    };
  }
}
