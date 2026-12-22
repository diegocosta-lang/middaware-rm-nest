import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SensediaModule } from '../sensedia/sensedia.module';
import { AsoController } from './aso.controller';
import { AsoService } from './aso.service';
import {
  lerAsoBackend,
  RM_ASO_BACKEND,
  SensediaAsoBackend,
  SoapAsoBackend,
} from './rm-backend';
import { RmSoapClient } from './rm-soap.client';

@Module({
  imports: [SensediaModule],
  controllers: [AsoController],
  providers: [
    AsoService,
    RmSoapClient,
    SoapAsoBackend,
    SensediaAsoBackend,
    {
      // ASO_BACKEND=soap (padrão) -> RM direto via SOAP; ASO_BACKEND=sensedia -> API Sensedia
      provide: RM_ASO_BACKEND,
      inject: [ConfigService, SoapAsoBackend, SensediaAsoBackend],
      useFactory: (
        config: ConfigService,
        soap: SoapAsoBackend,
        sensedia: SensediaAsoBackend,
      ) => {
        const nome = lerAsoBackend(config.get<string>('asoBackend'));
        new Logger('ASO').log(`Backend do ASO: ${nome}`);
        return nome === 'sensedia' ? sensedia : soap;
      },
    },
  ],
})
export class AsoModule {}
