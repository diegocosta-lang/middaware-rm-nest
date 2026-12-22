import { ApiEmpresa } from '../sensedia/empresa';
import {
  BadRequestException,
  HttpException,
  Logger,
  Body,
  Controller,
  HttpCode,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { ApiBody, ApiOperation, ApiQuery, ApiSecurity } from '@nestjs/swagger';
import { validateSync } from 'class-validator';
import * as Express from 'express';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { AsoService } from './aso.service';
import { LoteRequest } from './dto/aso.dto';

@Controller('middleware-api/aso')
@UseGuards(ApiKeyGuard)
export class AsoController {
  private readonly logger = new Logger('ASO');

  constructor(private readonly aso: AsoService) {}

  @ApiEmpresa()
  @Post('consultas-exames')
  @ApiOperation({
    summary: 'Criar consultas e exames em lote',
    description:
      'Grava as consultas e depois os exames no RM. O caminho até o RM é definido por ASO_BACKEND ' +
      '(soap = RM direto | sensedia = API Sensedia). Use dry_run=true para simular sem gravar.',
  })
  @ApiSecurity('apiKey')
  @ApiQuery({ name: 'coligada', required: false, type: Number })
  @ApiQuery({ name: 'usuario', required: false, type: String })
  @ApiQuery({ name: 'dry_run', required: false, type: Boolean, example: true })
  @ApiBody({
    type: LoteRequest,
    description:
      'Objeto com "itens" (como no exemplo) ou só o array de itens. ' +
      'coligada, usuario e dry_run também podem ir na query (a query tem prioridade).',
    examples: {
      completo: {
        summary: 'Consulta ASO com exames (simulação)',
        value: {
          coligada: 1,
          dry_run: true,
          itens: [
            {
              codpessoa: 1784,
              chapa: '70000004571',
              consulta: {
                data: '2026-12-16',
                horaconsulta: 1015,
                codtipoconsulta: '7',
                codtipoconsultaesocial: 'P',
                codentidade: '0000000000000292',
                codmedico: 2,
                apto: 1,
                tipo: 1,
                observacao: 'ASO periódico',
              },
              exames: [
                {
                  codexame: '0031',
                  data: '2026-12-16',
                  tipoexame: 'P',
                  resultnormal: 1,
                  apto: 1,
                  ativoocupacional: 1,
                  codprocedimento: '0295',
                  examereferencial: 1,
                },
              ],
            },
          ],
        },
      },
      minimo: {
        summary: 'Campos obrigatórios apenas',
        value: {
          dry_run: true,
          itens: [
            {
              codpessoa: 1784,
              consulta: {
                data: '2026-12-16',
                codtipoconsulta: '7',
                codentidade: '0000000000000292',
              },
              exames: [{ codexame: '0031' }],
            },
          ],
        },
      },
    },
  })
  @HttpCode(200)
  async create(
    @Body() body: unknown,
    @Query('coligada') coligadaQ: string | undefined,
    @Query('usuario') usuarioQ: string | undefined,
    @Query('dry_run') dryRunQ: string | undefined,
    @Res({ passthrough: true }) res: Express.Response,
    @Query('empresa') empresa?: string,
  ) {
    let req: LoteRequest;
    try {
      req = this.parseAndValidate(body, coligadaQ, usuarioQ, dryRunQ);
    } catch (err) {
      const detalhe =
        err instanceof HttpException
          ? JSON.stringify(err.getResponse())
          : String(err);
      this.logger.warn(`requisição recusada (payload inválido): ${detalhe}`);
      throw err;
    }
    const totalExames = req.itens.reduce(
      (n, i) => n + (i.exames?.length || 0),
      0,
    );
    this.logger.log(
      `requisição recebida: ${req.itens.length} consulta(s), ${totalExames} exame(s), ` +
        `coligada=${req.coligada ?? 1}, dry_run=${req.dry_run === true}`,
    );
    try {
      const { result, httpStatus } = await this.aso.createLote(req, empresa);
      res.status(httpStatus);
      this.logger.log(
        `resposta HTTP ${httpStatus}: status=${result.status}${result.step ? `, step=${result.step}` : ''}`,
      );
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`requisição recusada: ${msg}`);
      throw new BadRequestException({
        status: 'error',
        message: msg,
        error: msg,
        consultas_criadas: false,
        exames_criados: false,
      });
    }
  }

  private parseAndValidate(
    body: unknown,
    coligadaQ?: string,
    usuarioQ?: string,
    dryRunQ?: string,
  ): LoteRequest {
    const raw: Record<string, unknown> = { itens: [] };

    if (Array.isArray(body)) {
      raw.itens = body;
    } else if (body && typeof body === 'object') {
      const obj = body as Record<string, unknown>;
      if (Array.isArray(obj.itens)) raw.itens = obj.itens;
      else if (Array.isArray(obj.lote)) raw.itens = obj.lote;
      if (obj.coligada !== undefined) raw.coligada = obj.coligada;
      if (obj.usuario !== undefined) raw.usuario = obj.usuario;
      if (obj.dry_run !== undefined) raw.dry_run = obj.dry_run;
    }

    if (coligadaQ !== undefined && coligadaQ !== '') {
      const n = Number.parseInt(coligadaQ, 10);
      if (Number.isNaN(n)) {
        throw new BadRequestException({
          status: 'error',
          error: 'query coligada inválida',
          consultas_criadas: false,
          exames_criados: false,
        });
      }
      raw.coligada = n;
    }
    if (usuarioQ) raw.usuario = usuarioQ;
    if (dryRunQ) {
      raw.dry_run = dryRunQ === '1' || dryRunQ.toLowerCase() === 'true';
    }

    const req = plainToInstance(LoteRequest, raw, {
      enableImplicitConversion: true,
      exposeDefaultValues: true,
    });

    const errors = validateSync(req, {
      whitelist: true,
      forbidNonWhitelisted: true,
      validationError: { target: false },
    });

    if (errors.length) {
      const details = errors.flatMap((e) => Object.values(e.constraints || {}));
      // nested
      for (const e of errors) {
        if (e.children?.length) {
          for (const c of e.children) {
            details.push(...Object.values(c.constraints || {}));
            for (const gc of c.children || []) {
              details.push(...Object.values(gc.constraints || {}));
              for (const ggc of gc.children || []) {
                details.push(...Object.values(ggc.constraints || {}));
              }
            }
          }
        }
      }
      throw new BadRequestException({
        status: 'error',
        error: 'payload inválido',
        details: [...new Set(details)].slice(0, 20),
        consultas_criadas: false,
        exames_criados: false,
      });
    }

    if (!req.itens?.length) {
      throw new BadRequestException({
        status: 'error',
        error: 'payload inválido: envie um array de itens ou {"itens":[...]}',
        consultas_criadas: false,
        exames_criados: false,
      });
    }

    // garante tipos numéricos após transform
    for (const item of req.itens) {
      item.codpessoa = Number(item.codpessoa);
      if (!Number.isInteger(item.codpessoa) || item.codpessoa < 1) {
        throw new BadRequestException({
          status: 'error',
          error: 'codpessoa deve ser inteiro positivo',
          consultas_criadas: false,
          exames_criados: false,
        });
      }
    }

    return req;
  }
}
