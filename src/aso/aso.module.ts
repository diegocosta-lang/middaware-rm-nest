import { Module } from '@nestjs/common';
import { AsoController } from './aso.controller';
import { AsoService } from './aso.service';
import { RmSoapClient } from './rm-soap.client';

@Module({
  controllers: [AsoController],
  providers: [AsoService, RmSoapClient],
})
export class AsoModule {}
