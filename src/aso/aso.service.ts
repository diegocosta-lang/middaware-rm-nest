import { comEmpresa } from '../sensedia/empresa';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ItemDto, LoteRequest, LoteResult } from './dto/aso.dto';
import { describeRmError } from './rm-error';
import {
  DS_CONSULTAS,
  DS_EXAMES,
  normalizarDatas,
  RM_ASO_BACKEND,
} from './rm-backend';
import type { RmAsoBackend } from './rm-backend';
import { isSaveError, parseConsultasPk, parseExamesPk } from './rm-soap.client';
import {
  buildConsultasRows,
  buildConsultasXml,
  buildExamesRows,
  buildExamesXml,
} from './xml.builder';

@Injectable()
export class AsoService {
  private readonly logger = new Logger('ASO');

  constructor(@Inject(RM_ASO_BACKEND) private readonly rm: RmAsoBackend) {}

  async createLote(req: LoteRequest, empresa?: string) {
    if (empresa !== undefined && this.rm.nome !== 'sensedia') {
      throw new BadRequestException('empresa exige ASO_BACKEND=sensedia');
    }
    if (this.rm.nome === 'soap') return this.processarLote(req);
    return comEmpresa(empresa, () => this.processarLote(req));
  }

  private async processarLote(
    req: LoteRequest,
  ): Promise<{ result: LoteResult; httpStatus: number }> {
    this.validateLote(req.itens);

    const coligada =
      Number.isInteger(req.coligada) && (req.coligada as number) > 0
        ? (req.coligada as number)
        : 1;
    // usuario só se passou no DTO (regex seguro); senão usuário de serviço fixo
    const usuario = req.usuario || 'totvs.rm.tbc';
    const totalExames = req.itens.reduce((n, i) => n + i.exames.length, 0);

    // dry_run não chama o RM: usa CODCONSULTAPRONT provisório só para montar o XML
    if (req.dry_run) {
      req.itens.forEach((item, i) => {
        item.consulta.codconsultapront = String(i + 1);
      });
      const fakeIds = req.itens.map(() => '999');
      this.logger.log(
        `DRY-RUN (backend ${this.rm.nome}): ${req.itens.length} consulta(s) e ${totalExames} exame(s) montados, ` +
          'nada enviado ao RM (readview e saverecord NÃO são chamados)',
      );
      const base = {
        status: 'dry_run',
        consultas_criadas: false,
        exames_criados: false,
        dry_run: true,
        backend: this.rm.nome,
      };
      if (this.rm.nome === 'sensedia') {
        return {
          httpStatus: 200,
          result: {
            ...base,
            message:
              'Dry-run: JSONs montados (Sensedia), nada foi gravado no RM',
            json_consulta: buildConsultasRows(req.itens, coligada).map(
              normalizarDatas,
            ),
            json_exames: buildExamesRows(req.itens, coligada, fakeIds).map(
              normalizarDatas,
            ),
          },
        };
      }
      return {
        httpStatus: 200,
        result: {
          ...base,
          message: 'Dry-run: XMLs montados, nada foi gravado no RM',
          xml_consulta: buildConsultasXml(req.itens, coligada),
          xml_exames: buildExamesXml(req.itens, coligada, fakeIds),
        },
      };
    }

    try {
      await this.assignCodConsultaPront(req.itens, coligada, usuario);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const { rmMessage } = describeRmError('consultas', raw);
      return {
        httpStatus: 502,
        result: {
          status: 'error',
          step: 'consultas',
          message: 'Falha ao calcular o código sequencial da consulta',
          rm_message: rmMessage,
          error: rmMessage,
          consultas_criadas: false,
          exames_criados: false,
        },
      };
    }

    const rowsConsulta = buildConsultasRows(req.itens, coligada);

    this.logger.log(
      `passo 1: ${req.itens.length} consulta(s) -> ${DS_CONSULTAS} (backend ${this.rm.nome})`,
    );
    let res1: string;
    try {
      res1 = await this.rm.salvarConsultas(coligada, rowsConsulta, usuario);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      let { message, rmMessage } = describeRmError('consultas', raw);
      if (raw.includes('erro ao chamar')) {
        message = 'Falha ao criar consulta(s) no RM';
      }
      return {
        httpStatus: 502,
        result: {
          status: 'error',
          step: 'consultas',
          message,
          rm_message: rmMessage,
          error: rmMessage,
          consultas_criadas: false,
          exames_criados: false,
        },
      };
    }

    if (isSaveError(res1)) {
      const { message, rmMessage } = describeRmError('consultas', res1);
      return {
        httpStatus: 502,
        result: {
          status: 'error',
          step: 'consultas',
          message,
          rm_message: rmMessage,
          error: rmMessage,
          consultas_criadas: false,
          exames_criados: false,
        },
      };
    }

    const consultas = parseConsultasPk(res1, req.itens);
    if (consultas.length !== req.itens.length) {
      const msg = `esperava ${req.itens.length} IDCONSULTA, vieram ${consultas.length}`;
      return {
        httpStatus: 502,
        result: {
          status: 'error',
          step: 'consultas',
          message: msg,
          rm_message: res1,
          error: `${msg}: ${res1}`,
          consultas_criadas: false,
          exames_criados: false,
        },
      };
    }

    const ids = consultas.map((c) => c.idconsulta);
    ids.forEach((id, i) =>
      this.logger.log(
        `consulta criada: pessoa ${req.itens[i].codpessoa} -> IDCONSULTA ${id}`,
      ),
    );

    const rowsExames = buildExamesRows(req.itens, coligada, ids);
    this.logger.log(
      `passo 2: ${totalExames} exame(s) -> ${DS_EXAMES} (backend ${this.rm.nome})`,
    );

    let res2: string;
    try {
      res2 = await this.rm.salvarExames(coligada, rowsExames, usuario);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      let { message, rmMessage } = describeRmError('exames', raw);
      if (raw.includes('erro ao chamar')) {
        message = 'Consulta(s) criadas, mas falha ao gravar exames no RM';
      }
      return {
        httpStatus: 502,
        result: {
          status: 'error',
          step: 'exames',
          message,
          rm_message: rmMessage,
          error: rmMessage,
          warning: `consultas ${ids.join(', ')} foram criadas e estão SEM exames`,
          consultas_criadas: true,
          exames_criados: false,
          consultas,
        },
      };
    }

    if (isSaveError(res2)) {
      const { message, rmMessage } = describeRmError('exames', res2);
      return {
        httpStatus: 502,
        result: {
          status: 'error',
          step: 'exames',
          message,
          rm_message: rmMessage,
          error: rmMessage,
          warning: `consultas ${ids.join(', ')} foram criadas e estão SEM exames`,
          consultas_criadas: true,
          exames_criados: false,
          consultas,
        },
      };
    }

    const exames = parseExamesPk(res2);
    this.logger.log(
      `OK: ${consultas.length} consulta(s), ${exames.length} exame(s)`,
    );
    return {
      httpStatus: 201,
      result: {
        status: 'success',
        message: `${consultas.length} consulta(s) e ${exames.length} exame(s) gravados no RM`,
        consultas_criadas: true,
        exames_criados: true,
        consultas,
        exames,
      },
    };
  }

  private async assignCodConsultaPront(
    itens: ItemDto[],
    coligada: number,
    usuario: string,
  ): Promise<void> {
    const ultimo = new Map<number, number>();
    const visto = new Set<number>();

    for (const item of itens) {
      if (visto.has(item.codpessoa)) continue;
      visto.add(item.codpessoa);
      const pessoa = Number(item.codpessoa);
      if (!Number.isInteger(pessoa) || pessoa < 1) {
        throw new Error('codpessoa inválido para filtro RM');
      }
      this.logger.log(
        `lendo último CODCONSULTAPRONT da pessoa ${pessoa} (backend ${this.rm.nome})`,
      );
      ultimo.set(
        item.codpessoa,
        await this.rm.ultimoCodConsultaPront(coligada, pessoa, usuario),
      );
    }

    for (const item of itens) {
      const n = (ultimo.get(item.codpessoa) || 0) + 1;
      ultimo.set(item.codpessoa, n);
      item.consulta.codconsultapront = String(n);
      this.logger.log(`pessoa ${item.codpessoa} -> CODCONSULTAPRONT ${n}`);
    }
  }

  private validateLote(itens: ItemDto[]) {
    if (!itens?.length) {
      throw new Error(
        'lote vazio: informe ao menos um item com consulta e exames',
      );
    }
    itens.forEach((item, i) => {
      if (!item.codpessoa || item.codpessoa <= 0) {
        throw new Error(`item[${i}]: codpessoa é obrigatório`);
      }
      if (!item.consulta?.data?.trim()) {
        throw new Error(`item[${i}]: consulta.data é obrigatória`);
      }
      if (!item.consulta?.codtipoconsulta?.trim()) {
        throw new Error(`item[${i}]: consulta.codtipoconsulta é obrigatório`);
      }
      if (!item.consulta?.codentidade?.trim()) {
        throw new Error(
          `item[${i}]: consulta.codentidade é obrigatório (Serviço de Saúde)`,
        );
      }
      if (!item.exames?.length) {
        throw new Error(`item[${i}]: informe ao menos um exame`);
      }
      item.exames.forEach((ex, j) => {
        if (!ex.codexame?.trim()) {
          throw new Error(`item[${i}].exames[${j}]: codexame é obrigatório`);
        }
      });
    });
  }
}
