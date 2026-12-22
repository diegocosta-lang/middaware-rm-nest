import { Module } from '@nestjs/common';
import { SensediaAuthService } from './sensedia-auth.service';
import { SensediaController } from './sensedia.controller';
import { SensediaRmFolhaService } from './sensedia-rmfolha.service';

/** Integração com a API Sensedia. Importe este módulo para usar os serviços exportados. */
@Module({
  controllers: [SensediaController],
  providers: [SensediaAuthService, SensediaRmFolhaService],
  exports: [SensediaAuthService, SensediaRmFolhaService],
})
export class SensediaModule {}
