import { Injectable, Logger } from '@nestjs/common';
import {
  ItemDto,
  LoteRequest,
  LoteResult,
} from './dto/aso.dto';
import { describeRmError } from './rm-error';
import {
  RmSoapClient,
  isSaveError,
  parseConsultasPk,
  parseExamesPk,
} from './rm-soap.client';
import {
  buildConsultasXml,
  buildExamesXml,
  maxCodConsultaPront,
} from './xml.builder';

const DS_CONSULTAS = 'SmtConsultasProntData';
const DS_EXAMES = 'SmtExamesProntPessoaData';

@Injectable()
export class AsoService {
  private readonly logger = new Logger('ASO');

  constructor(private readonly soap: RmSoapClient) {}

  async createLote(req: LoteRequest): Promise<{ result: LoteResult; httpStatus: number }> {
    this.validateLote(req.itens);

    const coligada = Number.isInteger(req.coligada) && (req.coligada as number) > 0
      ? (req.coligada as number)
      : 1;
    // usuario só se passou no DTO (regex seguro); senão usuário de serviço fixo
    const usuario = req.usuario || 'service_middleware';
    const totalExames = req.itens.reduce((n, i) => n + i.exames.length, 0);

    // dry_run não chama o RM: usa CODCONSULTAPRONT provisório só para montar o XML
    if (req.dry_run) {
      req.itens.forEach((item, i) => {
        item.consulta.codconsultapront = String(i + 1);
      });
      const xmlConsulta = buildConsultasXml(req.itens, coligada);
      const fakeIds = req.itens.map(() => '999');
      return {
        httpStatus: 200,
        result: {
          status: 'dry_run',
          message: 'Dry-run: XMLs montados, nada foi gravado no RM',
          consultas_criadas: false,
          exames_criados: false,
          dry_run: true,
          xml_consulta: xmlConsulta,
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

    const xmlConsulta = buildConsultasXml(req.itens, coligada);

    this.logger.log(`passo 1: ${req.itens.length} consulta(s) -> ${DS_CONSULTAS}`);
    let res1: string;
    try {
      res1 = await this.soap.saveRecord(coligada, DS_CONSULTAS, xmlConsulta, usuario);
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
      this.logger.log(`consulta criada: pessoa ${req.itens[i].codpessoa} -> IDCONSULTA ${id}`),
    );

    const xmlExames = buildExamesXml(req.itens, coligada, ids);
    this.logger.log(`passo 2: ${totalExames} exame(s) -> ${DS_EXAMES}`);

    let res2: string;
    try {
      res2 = await this.soap.saveRecord(coligada, DS_EXAMES, xmlExames, usuario);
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
    this.logger.log(`OK: ${consultas.length} consulta(s), ${exames.length} exame(s)`);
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
      const filtro = `CODCOLIGADA=${coligada} AND CODPESSOA=${pessoa}`;
      this.logger.log(`lendo último CODCONSULTAPRONT da pessoa ${pessoa}`);
      const raw = await this.soap.readView(coligada, DS_CONSULTAS, filtro, usuario);
      ultimo.set(item.codpessoa, maxCodConsultaPront(raw));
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
      throw new Error('lote vazio: informe ao menos um item com consulta e exames');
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
