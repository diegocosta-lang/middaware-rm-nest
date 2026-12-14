import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import * as Express from 'express';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { AsoService } from './aso.service';
import { LoteRequest } from './dto/aso.dto';

@Controller('middleware-api/aso')
@UseGuards(ApiKeyGuard)
export class AsoController {
  constructor(private readonly aso: AsoService) {}

  @Post('consultas-exames')
  @HttpCode(200)
  async create(
    @Body() body: unknown,
    @Query('coligada') coligadaQ: string | undefined,
    @Query('usuario') usuarioQ: string | undefined,
    @Query('dry_run') dryRunQ: string | undefined,
    @Res({ passthrough: true }) res: Express.Response,
  ) {
    const req = this.parseAndValidate(body, coligadaQ, usuarioQ, dryRunQ);
    try {
      const { result, httpStatus } = await this.aso.createLote(req);
      res.status(httpStatus);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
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
