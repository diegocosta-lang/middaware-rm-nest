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
import * as Express from 'express';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { AsoService } from './aso.service';
import { ItemDto, LoteRequest } from './dto/aso.dto';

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
    const req = this.parseRequest(body, coligadaQ, usuarioQ, dryRunQ);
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

  private parseRequest(
    body: unknown,
    coligadaQ?: string,
    usuarioQ?: string,
    dryRunQ?: string,
  ): LoteRequest {
    let req: LoteRequest = { itens: [] };

    if (Array.isArray(body)) {
      req.itens = body as ItemDto[];
    } else if (body && typeof body === 'object') {
      const obj = body as Record<string, unknown>;
      if (Array.isArray(obj.itens)) req.itens = obj.itens as ItemDto[];
      else if (Array.isArray(obj.lote)) req.itens = obj.lote as ItemDto[];
      if (typeof obj.coligada === 'number') req.coligada = obj.coligada;
      if (typeof obj.usuario === 'string') req.usuario = obj.usuario;
      if (typeof obj.dry_run === 'boolean') req.dry_run = obj.dry_run;
    }

    if (coligadaQ) {
      const n = parseInt(coligadaQ, 10);
      if (!Number.isNaN(n)) req.coligada = n;
    }
    if (usuarioQ) req.usuario = usuarioQ;
    if (dryRunQ) {
      req.dry_run = dryRunQ === '1' || dryRunQ.toLowerCase() === 'true';
    }

    if (!req.itens?.length) {
      throw new BadRequestException({
        status: 'error',
        error: 'payload inválido: envie um array de itens ou {"itens":[...]}',
        consultas_criadas: false,
        exames_criados: false,
      });
    }
    return req;
  }
}
