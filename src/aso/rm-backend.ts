import { HttpException, Injectable } from '@nestjs/common';
import { SensediaRmFolhaService } from '../sensedia/sensedia-rmfolha.service';
import { RmSoapClient } from './rm-soap.client';
import { maxCodConsultaPront, Registro, rowsToXml } from './xml.builder';

export const DS_CONSULTAS = 'SmtConsultasProntData';
export const DS_EXAMES = 'SmtExamesProntPessoaData';

export type AsoBackendNome = 'soap' | 'sensedia';

/** Token de injeção do backend escolhido por ASO_BACKEND. */
export const RM_ASO_BACKEND = Symbol('RM_ASO_BACKEND');

/**
 * Como o ASO conversa com o RM. As duas implementações recebem os mesmos registros
 * e devolvem o SaveRecordResult como texto (chaves ou mensagem de erro do RM).
 * Falhas de comunicação lançam Error com "erro ao chamar RM" na mensagem.
 */
export interface RmAsoBackend {
  readonly nome: AsoBackendNome;
  ultimoCodConsultaPront(
    coligada: number,
    codpessoa: number,
    usuario: string,
  ): Promise<number>;
  salvarConsultas(
    coligada: number,
    rows: Registro[],
    usuario: string,
  ): Promise<string>;
  salvarExames(
    coligada: number,
    rows: Registro[],
    usuario: string,
  ): Promise<string>;
}

function filtroPessoa(coligada: number, codpessoa: number): string {
  return `CODCOLIGADA=${coligada} AND CODPESSOA=${codpessoa}`;
}

/** RM direto: envelopes SOAP em RM_BASE_URL/wsDataServer/IwsDataServer (XML, Basic Auth). */
@Injectable()
export class SoapAsoBackend implements RmAsoBackend {
  readonly nome = 'soap' as const;

  constructor(private readonly soap: RmSoapClient) {}

  async ultimoCodConsultaPront(
    coligada: number,
    codpessoa: number,
    usuario: string,
  ) {
    const xml = await this.soap.readView(
      coligada,
      DS_CONSULTAS,
      filtroPessoa(coligada, codpessoa),
      usuario,
    );
    return maxCodConsultaPront(xml);
  }

  salvarConsultas(coligada: number, rows: Registro[], usuario: string) {
    const xml = rowsToXml('SmtConsultasPront', 'VCONSULTASPRONT', rows);
    return this.soap.saveRecord(coligada, DS_CONSULTAS, xml, usuario);
  }

  salvarExames(coligada: number, rows: Registro[], usuario: string) {
    const xml = rowsToXml('SmtExamesProntPessoa', 'VEXAMESPRONT', rows);
    return this.soap.saveRecord(coligada, DS_EXAMES, xml, usuario);
  }
}

/**
 * Via Sensedia: readview/saverecord em JSON com Bearer token.
 * Mantém o mesmo Contexto do SOAP (CODSISTEMA=T, coligada e usuário da requisição).
 */
@Injectable()
export class SensediaAsoBackend implements RmAsoBackend {
  readonly nome = 'sensedia' as const;

  constructor(private readonly sensedia: SensediaRmFolhaService) {}

  async ultimoCodConsultaPront(
    coligada: number,
    codpessoa: number,
    usuario: string,
  ) {
    const rows = await this.chamar(() =>
      this.sensedia.readView<{ CODCONSULTAPRONT?: number | string }>(
        DS_CONSULTAS,
        filtroPessoa(coligada, codpessoa),
        contextoAso(coligada, usuario),
      ),
    );
    let max = 0;
    for (const r of rows) {
      const n = Number.parseInt(String(r.CODCONSULTAPRONT ?? ''), 10);
      if (!Number.isNaN(n) && n > max) max = n;
    }
    return max;
  }

  salvarConsultas(coligada: number, rows: Registro[], usuario: string) {
    return this.chamar(() =>
      this.sensedia.saveRecordBruto(
        DS_CONSULTAS,
        rows.map(normalizarDatas),
        contextoAso(coligada, usuario),
      ),
    );
  }

  salvarExames(coligada: number, rows: Registro[], usuario: string) {
    return this.chamar(() =>
      this.sensedia.saveRecordBruto(
        DS_EXAMES,
        rows.map(normalizarDatas),
        contextoAso(coligada, usuario),
      ),
    );
  }

  /** Converte falhas da Sensedia (HttpException) no Error que o AsoService já trata. */
  private async chamar<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof HttpException) {
        const resp = err.getResponse() as Record<string, unknown> | string;
        const detalhe =
          typeof resp === 'string'
            ? resp
            : [
                resp.error,
                resp.codigo,
                resp.http_status && `HTTP ${resp.http_status}`,
                resp.detalhe,
              ]
                .filter(Boolean)
                .join(' | ');
        throw new Error(
          `erro ao chamar RM via Sensedia: ${detalhe || err.message}`,
        );
      }
      throw err;
    }
  }
}

const SO_DATA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * O saverecord da Sensedia precisa da data completa ("2026-12-16T00:00:00").
 * Com só o dia, o RM falha nos exames com "Collection was modified" (DATAEXAME é chave).
 */
export function normalizarDatas(row: Registro): Registro {
  const out: Registro = { ...row };
  for (const [k, v] of Object.entries(out)) {
    if (k.startsWith('DATA') && typeof v === 'string' && SO_DATA.test(v)) {
      out[k] = `${v}T00:00:00`;
    }
  }
  return out;
}

/** Mesmo Contexto usado pelo SOAP do ASO. */
export function contextoAso(coligada: number, usuario: string): string {
  return `CODCOLIGADA=${coligada};CODSISTEMA=T;CODUSUARIO=${usuario}`;
}

export function lerAsoBackend(valor: string | undefined): AsoBackendNome {
  const v = (valor || 'soap').trim().toLowerCase();
  if (v === 'soap' || v === 'sensedia') return v;
  throw new Error(
    `ASO_BACKEND inválido: "${valor}". Use "soap" ou "sensedia".`,
  );
}
