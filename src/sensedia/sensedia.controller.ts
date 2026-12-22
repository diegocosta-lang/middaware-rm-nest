import { ApiEmpresa, comEmpresa } from '../sensedia/empresa';
import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { SaveRecordResultado } from './dto/save-record.dto';
import {
  ConsultasProntResponse,
  SensediaRmFolhaService,
} from './sensedia-rmfolha.service';

@Controller('middleware-api/sensedia')
export class SensediaController {
  constructor(private readonly rmFolha: SensediaRmFolhaService) {}

  @ApiEmpresa()
  @Post('consultas-pront/:codpessoa')
  @HttpCode(200)
  @ApiOperation({
    summary: '1) ReadView — último CODCONSULTAPRONT (SmtConsultasProntData)',
    description:
      'Consulta o RM via Sensedia (readview) com filtro CODCOLIGADA=1 AND CODPESSOA={codpessoa}. ' +
      'Retorna as consultas (mais recente primeiro) e o ultimo_codconsultapront.',
  })
  @ApiParam({ name: 'codpessoa', type: Number, example: 1784 })
  @ApiOkResponse({ type: ConsultasProntResponse })
  consultasPront(
    @Param('codpessoa', ParseIntPipe) codpessoa: number,
    @Query('empresa') empresa?: string,
  ): Promise<ConsultasProntResponse> {
    return comEmpresa(empresa, () =>
      this.rmFolha.consultarConsultasPront(codpessoa),
    );
  }

  @ApiEmpresa()
  @Post('consultas-pront')
  @HttpCode(200)
  @ApiOperation({
    summary: '2) SaveRecord — consulta (SmtConsultasProntData)',
    description:
      'Grava consultas no RM via Sensedia (saverecord). Use IDCONSULTA=-1 para o RM gerar o código, ' +
      'que volta em chaves[].IDCONSULTA. ATENÇÃO: grava em produção. ' +
      'Use dry_run=true para só validar e ver o que seria enviado.',
  })
  @ApiQuery({ name: 'dry_run', required: false, type: Boolean, example: true })
  @ApiBody({
    schema: {
      type: 'array',
      items: { type: 'object', additionalProperties: true },
    },
    examples: {
      exemplo: {
        summary: 'Uma consulta (IDCONSULTA=-1 gera novo código)',
        value: [
          {
            CODCOLIGADA: 1,
            CODCONSULTAPRONT: 1,
            IDCONSULTA: -1,
            CODPESSOA: 1784,
            CODMEDICO: 2,
            DATACONSULTA: '2026-12-16T11:42:00',
            APTO: 1,
            NOME: 'NOME DA PESSOA',
            CODTIPOCONSULTA: '7',
            TIPO: 1,
            CODTIPOCONSULTAESOCIAL: 'P',
          },
        ],
      },
    },
  })
  @ApiOkResponse({ type: SaveRecordResultado })
  salvarConsultasPront(
    @Body() body: unknown,
    @Query('dry_run') dryRun?: string,
    @Query('empresa') empresa?: string,
  ): Promise<SaveRecordResultado> {
    return comEmpresa(empresa, () =>
      this.rmFolha.salvarConsultasPront(body, isDryRun(dryRun)),
    );
  }

  @ApiEmpresa()
  @Post('exames-pront')
  @HttpCode(200)
  @ApiOperation({
    summary: '3) SaveRecord — exames (SmtExamesProntPessoaData)',
    description:
      'Repassa o array JSON ao RM via Sensedia (saverecord). ATENÇÃO: grava em produção. ' +
      'Use dry_run=true para só validar e ver o que seria enviado.',
  })
  @ApiQuery({ name: 'dry_run', required: false, type: Boolean, example: true })
  @ApiBody({
    schema: {
      type: 'array',
      items: { type: 'object', additionalProperties: true },
    },
    examples: {
      exemplo: {
        summary: 'Dois exames',
        value: [
          {
            CODCOLIGADA: 1,
            CODPESSOA: 1784,
            IDCONSULTA: 143471,
            CODEXAME: '0031',
            DATAEXAME: '2026-12-16T00:00:00',
            CODENTIDADE: '0000000000000292',
            TIPOEXAME: 'P',
            RESULTNORMAL: 1,
            APTO: 1,
            ATIVOOCUPACIONAL: 1,
            CID: '',
            CODPROCEDIMENTO: '0295',
            EXAMEREFERENCIAL: 1,
          },
        ],
      },
    },
  })
  @ApiOkResponse({ type: SaveRecordResultado })
  salvarExamesPront(
    @Body() body: unknown,
    @Query('dry_run') dryRun?: string,
    @Query('empresa') empresa?: string,
  ): Promise<SaveRecordResultado> {
    return comEmpresa(empresa, () =>
      this.rmFolha.salvarExamesPront(body, isDryRun(dryRun)),
    );
  }
}

function isDryRun(valor?: string): boolean {
  return ['true', '1'].includes((valor || '').trim().toLowerCase());
}
