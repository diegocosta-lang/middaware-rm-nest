import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError } from 'axios';
import {
  ConsultaPront,
  ConsultasProntResponse,
} from './dto/consulta-pront.dto';
import { ChaveGravada, SaveRecordResultado } from './dto/save-record.dto';
import { codigoErro, descreverErroRede, descreverProxy } from './http-log';
import { SensediaAuthService } from './sensedia-auth.service';

export { ConsultaPront, ConsultasProntResponse, SaveRecordResultado };

const READVIEW_PATH = '/rmfolha/v1/readview';
const SAVERECORD_PATH = '/rmfolha/v1/saverecord';
const READ_TIMEOUT_MS = 60_000;
const SAVE_TIMEOUT_MS = 120_000;

/** Contexto fixo do RM usado nas chamadas via Sensedia. */
const CONTEXTO_RM = 'CODSISTEMA=P;CODCOLIGADA=0;CODUSUARIO=totvs.rm.tbc';
const DATASERVER_CONSULTAS_PRONT = 'SmtConsultasProntData';
const DATASERVER_EXAMES_PRONT = 'SmtExamesProntPessoaData';
const CODCOLIGADA_CONSULTAS_PRONT = 1;
/** Limite de registros por gravação (proteção contra lotes acidentais enormes). */
export const MAX_REGISTROS_SAVE = 500;

/** Campos da chave devolvida pelo SaveRecord de SmtConsultasProntData ("1;143471"). */
const PK_CONSULTAS_PRONT = ['CODCOLIGADA', 'IDCONSULTA'] as const;

/** Campos da chave devolvida pelo SaveRecord de SmtExamesProntPessoaData. */
const PK_EXAMES_PRONT = [
  'CODCOLIGADA',
  'CODPESSOA',
  'IDCONSULTA',
  'CODEXAME',
  'DATAEXAME',
] as const;

interface ReadViewResponse<T> {
  ReadViewResponse?: { ReadViewResult?: T[] | T | null };
}

interface SaveRecordResponse {
  SaveRecordResponse?: { SaveRecordResult?: string | null };
}

/** Recursos "rmfolha" da API Sensedia (RM TOTVS). */
@Injectable()
export class SensediaRmFolhaService {
  private readonly logger = new Logger('SensediaRmFolha');

  /** SENSEDIA_LOG_BODY=true: loga o corpo enviado e a resposta completa (contém dados de saúde). */
  private readonly logBody: boolean;

  constructor(
    private readonly auth: SensediaAuthService,
    @Optional() config?: ConfigService,
  ) {
    this.logBody = config?.get<boolean>('sensedia.logBody') === true;
  }

  /**
   * Consultas do prontuário (SmtConsultasProntData) de uma pessoa,
   * ordenadas da mais recente para a mais antiga.
   * Filtro: CODCOLIGADA=1 AND CODPESSOA={codpessoa}
   */
  async consultarConsultasPront(
    codpessoa: number,
  ): Promise<ConsultasProntResponse> {
    if (!Number.isSafeInteger(codpessoa) || codpessoa <= 0) {
      throw new BadRequestException(
        'codpessoa deve ser um número inteiro positivo',
      );
    }
    const etapa = '[1) ReadView — último CODCONSULTAPRONT]';
    this.logger.log(`${etapa} início: codpessoa=${codpessoa}`);
    const registros = await this.readView<ConsultaPront>(
      DATASERVER_CONSULTAS_PRONT,
      `CODCOLIGADA=${CODCOLIGADA_CONSULTAS_PRONT} AND CODPESSOA=${codpessoa}`,
    );
    const consultas = [...registros].sort(compararConsultasMaisRecentes);
    const codigos = consultas
      .map((c) => Number(c.CODCONSULTAPRONT))
      .filter((n) => Number.isFinite(n));
    const ultimo = codigos.length ? Math.max(...codigos) : null;
    this.logger.log(
      `${etapa} SUCESSO: codpessoa=${codpessoa}, ${consultas.length} consulta(s), ` +
        `ultimo_codconsultapront=${ultimo ?? 'nenhum'}` +
        (consultas.length
          ? `, IDCONSULTA: ${resumirLista(consultas.map((c) => c.IDCONSULTA))}`
          : ''),
    );
    return {
      codpessoa,
      total: consultas.length,
      ultimo_codconsultapront: ultimo,
      consultas,
    };
  }

  /**
   * 2) SaveRecord — consulta (SmtConsultasProntData).
   * Use IDCONSULTA=-1 para o RM gerar o código; ele volta em chaves[].IDCONSULTA.
   */
  salvarConsultasPront(
    registros: unknown,
    dryRun = false,
  ): Promise<SaveRecordResultado> {
    return this.salvar(
      '[2) SaveRecord — consulta]',
      DATASERVER_CONSULTAS_PRONT,
      PK_CONSULTAS_PRONT,
      registros,
      dryRun,
    );
  }

  /** 3) SaveRecord — exames (SmtExamesProntPessoaData). */
  salvarExamesPront(
    registros: unknown,
    dryRun = false,
  ): Promise<SaveRecordResultado> {
    return this.salvar(
      '[3) SaveRecord — exames]',
      DATASERVER_EXAMES_PRONT,
      PK_EXAMES_PRONT,
      registros,
      dryRun,
    );
  }

  /**
   * Valida o lote e grava via saverecord (corpo repassado como veio, campos dinâmicos do RM).
   * Com dryRun=true, só valida e devolve o que seria enviado (nada é gravado).
   */
  private async salvar(
    etapa: string,
    dataServerName: string,
    pk: readonly string[],
    registros: unknown,
    dryRun: boolean,
  ): Promise<SaveRecordResultado> {
    const lote = validarRegistros(registros);

    if (dryRun) {
      this.logger.log(
        `${etapa} DRY-RUN: ${lote.length} registro(s) validados, nada enviado à Sensedia`,
      );
      return {
        status: 'dry_run',
        dataServerName,
        total: lote.length,
        registros: lote,
      };
    }

    this.logger.log(`${etapa} início: enviando ${lote.length} registro(s)`);
    const result = await this.saveRecord(dataServerName, lote);
    const chaves = parseChavesSaveRecord(result, pk);
    this.logger.log(
      `${etapa} SUCESSO: ${chaves.length} registro(s) gravado(s) | chaves: ${resumirLista(chaves.map((c) => c.chave))}`,
    );
    return { status: 'ok', dataServerName, total: chaves.length, chaves };
  }

  /**
   * POST {base}/rmfolha/v1/readview com DataServerName, Contexto e Filtro no header.
   * Público para outros módulos (ex.: ASO) que precisam de outro Contexto.
   */
  async readView<T>(
    dataServerName: string,
    filtro: string,
    contexto: string = CONTEXTO_RM,
  ): Promise<T[]> {
    const body = await this.post<ReadViewResponse<T>>(
      READVIEW_PATH,
      'ReadViewResponse',
      { DataServerName: dataServerName, Contexto: contexto, Filtro: filtro },
      null,
      READ_TIMEOUT_MS,
      `consultar ${dataServerName}`,
    );
    const result = body.ReadViewResponse?.ReadViewResult;
    const rows =
      result === undefined || result === null
        ? []
        : Array.isArray(result)
          ? result
          : [result];
    this.logger.log(
      `readview ${dataServerName}: ${rows.length} registro(s) retornado(s)`,
    );
    return rows;
  }

  /**
   * POST {base}/rmfolha/v1/saverecord com o JSON no corpo.
   * Retorna o texto do SaveRecordResult (uma chave por linha) ou lança 422 com a mensagem do RM.
   */
  private async saveRecord(
    dataServerName: string,
    registros: Record<string, unknown>[],
  ): Promise<string> {
    const result = await this.saveRecordBruto(dataServerName, registros);
    if (isErroSaveRecord(result)) {
      this.logger.error(
        `saverecord ${dataServerName} recusado pelo RM: ${result.slice(0, 1000)}`,
      );
      throw new UnprocessableEntityException({
        status: 'error',
        error: `O RM recusou a gravação em ${dataServerName}`,
        detalhe: result.slice(0, 4000) || 'SaveRecordResult vazio',
      });
    }
    return result;
  }

  /**
   * saverecord sem interpretar o resultado: devolve o SaveRecordResult como veio
   * (chaves gravadas ou a mensagem de erro do RM). Público para o ASO, que trata
   * o erro do RM do seu próprio jeito.
   */
  async saveRecordBruto(
    dataServerName: string,
    registros: Record<string, unknown>[],
    contexto: string = CONTEXTO_RM,
  ): Promise<string> {
    const body = await this.post<SaveRecordResponse>(
      SAVERECORD_PATH,
      'SaveRecordResponse',
      {
        'Content-Type': 'application/json',
        DataServerName: dataServerName,
        Contexto: contexto,
      },
      registros,
      SAVE_TIMEOUT_MS,
      `gravar ${dataServerName}`,
    );
    const result = String(body.SaveRecordResponse?.SaveRecordResult ?? '');
    this.logger.log(
      `saverecord ${dataServerName}: SaveRecordResult = ${resumirLista(linhasNaoVazias(result)) || '(vazio)'}`,
    );
    return result;
  }

  /**
   * Chamada autenticada à Sensedia: Bearer token do SensediaAuthService,
   * renovação do token e nova tentativa única em caso de 401.
   */
  private async post<T>(
    path: string,
    rootKey: string,
    headers: Record<string, string>,
    data: unknown,
    timeout: number,
    acao: string,
  ): Promise<T> {
    const url = `${this.auth.getBaseUrl()}${path}`;
    const call = async (forceRefresh: boolean) =>
      axios.post<unknown>(url, data, {
        headers: {
          ...headers,
          Authorization: await this.auth.getAuthorizationHeader(forceRefresh),
          Accept: 'application/json',
        },
        timeout,
      });

    this.logger.log(
      `POST ${url} (DataServerName=${headers.DataServerName ?? '-'}, ${descreverProxy(url)})`,
    );
    if (this.logBody) {
      this.logger.log(
        `[SENSEDIA_LOG_BODY] headers: DataServerName=${headers.DataServerName ?? '-'} | Contexto=${headers.Contexto ?? '-'}` +
          (headers.Filtro ? ` | Filtro=${headers.Filtro}` : ''),
      );
      if (data !== null && data !== undefined) {
        this.logger.log(
          `[SENSEDIA_LOG_BODY] corpo enviado: ${limitar(JSON.stringify(data))}`,
        );
      }
    }
    const inicio = Date.now();

    try {
      let response;
      try {
        response = await call(false);
      } catch (err) {
        // 401 = token expirado/revogado (a requisição não foi processada): renova e tenta de novo
        if ((err as AxiosError)?.response?.status !== 401) throw err;
        this.logger.warn(
          'Sensedia retornou 401; renovando token e repetindo a chamada',
        );
        this.auth.invalidateToken();
        response = await call(true);
      }
      this.logger.log(
        `Resposta Sensedia: HTTP ${response.status} em ${Date.now() - inicio} ms (${acao})`,
      );
      if (this.logBody) {
        this.logger.log(
          `[SENSEDIA_LOG_BODY] resposta: ${limitar(textoResposta(response.data).replace(/\s*[\r\n]+\s*/g, ' '))}`,
        );
      }
      const body = parseSensediaJson<T>(response.data, rootKey);
      if (!body) {
        throw new Error(`resposta em formato inesperado (sem ${rootKey})`);
      }
      return body;
    } catch (err) {
      if (err instanceof HttpException) throw err;
      const axiosErr = err as AxiosError;
      const status = axiosErr?.response?.status;
      const detalhe = textoResposta(axiosErr?.response?.data);
      const codigo = codigoErro(err);
      this.logger.error(
        `Falha ao ${acao} em POST ${url}${status ? ` (HTTP ${status})` : ''}: ${descreverErroRede(err)}` +
          (detalhe ? ` | ${detalhe.slice(0, 1000)}` : ''),
      );
      throw new BadGatewayException({
        status: 'error',
        error: `Falha ao ${acao} na API Sensedia`,
        url,
        ...(status ? { http_status: status } : {}),
        ...(codigo ? { codigo } : {}),
        ...(detalhe ? { detalhe: detalhe.slice(0, 4000) } : {}),
      });
    }
  }
}

/** Valida o lote do saverecord: array não vazio de objetos. */
function validarRegistros(registros: unknown): Record<string, unknown>[] {
  if (!Array.isArray(registros) || registros.length === 0) {
    throw new BadRequestException(
      'O corpo deve ser um array JSON com pelo menos um registro',
    );
  }
  if (registros.length > MAX_REGISTROS_SAVE) {
    throw new BadRequestException(
      `Máximo de ${MAX_REGISTROS_SAVE} registros por requisição`,
    );
  }
  const invalidos = registros
    .map((r, i) =>
      r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).length
        ? -1
        : i,
    )
    .filter((i) => i >= 0);
  if (invalidos.length) {
    throw new BadRequestException(
      `Registros inválidos (devem ser objetos não vazios) nas posições: ${invalidos.join(', ')}`,
    );
  }
  return registros as Record<string, unknown>[];
}

/** Uma linha por registro gravado, só com campos separados por ";". Qualquer outra coisa é erro do RM. */
function isErroSaveRecord(result: string): boolean {
  const linhas = linhasNaoVazias(result);
  return linhas.length === 0 || linhas.some((l) => !/^\d+;/.test(l));
}

function linhasNaoVazias(texto: string): string[] {
  return texto
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** "1;1784;143471;0031;16/12/2026 00:00:00" -> { CODCOLIGADA: 1, CODPESSOA: 1784, ... } */
export function parseChavesSaveRecord(
  result: string,
  campos: readonly string[],
): ChaveGravada[] {
  return linhasNaoVazias(result).map((linha) => {
    const partes = linha.split(';').map((p) => p.trim());
    const chave: ChaveGravada = { chave: linha };
    campos.forEach((campo, i) => {
      const valor = partes[i] ?? '';
      chave[campo] =
        /^\d+$/.test(valor) && !/^0\d/.test(valor) ? Number(valor) : valor;
    });
    return chave;
  });
}

/** Ordena por DATACONSULTA (+ HORACONSULTA) desc; empate por IDCONSULTA desc. */
function compararConsultasMaisRecentes(
  a: ConsultaPront,
  b: ConsultaPront,
): number {
  const chave = (c: ConsultaPront) =>
    `${(c.DATACONSULTA || '').slice(0, 10)}T${c.HORACONSULTA || (c.DATACONSULTA || '').slice(11, 16)}`;
  const porData = chave(b).localeCompare(chave(a));
  return porData !== 0 ? porData : (b.IDCONSULTA || 0) - (a.IDCONSULTA || 0);
}

function textoResposta(data: unknown): string {
  if (data === undefined || data === null) return '';
  return typeof data === 'string' ? data.trim() : JSON.stringify(data);
}

/**
 * A Sensedia devolve JSON inválido: vírgula sobrando no final (`{...},`) e,
 * no saverecord, quebras de linha cruas dentro de strings. O axios então entrega
 * o texto puro; aqui ele é corrigido e convertido.
 * Retorna null se o resultado não tiver a chave raiz esperada.
 */
export function parseSensediaJson<T>(data: unknown, rootKey: string): T | null {
  let body = data;
  if (typeof body === 'string') {
    const texto = body.trim().replace(/[,\s]+$/, '');
    if (!texto) return null;
    try {
      body = JSON.parse(escaparControlesEmStrings(texto));
    } catch {
      return null;
    }
  }
  if (body && typeof body === 'object' && rootKey in body) {
    return body as T;
  }
  return null;
}

/** Escapa \n, \r e \t que aparecem crus dentro de strings JSON. */
function escaparControlesEmStrings(json: string): string {
  let out = '';
  let emString = false;
  let escape = false;
  for (const ch of json) {
    if (emString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        emString = false;
      } else if (ch === '\n') {
        out += '\\n';
        continue;
      } else if (ch === '\r') {
        out += '\\r';
        continue;
      } else if (ch === '\t') {
        out += '\\t';
        continue;
      }
    } else if (ch === '"') {
      emString = true;
    }
    out += ch;
  }
  return out;
}

/** "a, b, c, ... (+N)" para não inundar o log com lotes grandes. */
function resumirLista(itens: unknown[], max = 20): string {
  const lista = itens.slice(0, max).map(String).join(', ');
  return itens.length > max ? `${lista}, ... (+${itens.length - max})` : lista;
}

function limitar(texto: string, max = 20_000): string {
  return texto.length > max
    ? `${texto.slice(0, max)}... (${texto.length} caracteres)`
    : texto;
}
