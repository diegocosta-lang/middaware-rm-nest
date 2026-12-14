import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { unescapeXml } from './pk-parse';

export {
  isSaveError,
  nonEmptyLines,
  parseConsultasPk,
  parseExamesPk,
} from './pk-parse';

const SOAP_NS = 'http://www.totvs.com/';
const TIMEOUT_MS = 300_000;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Injectable()
export class RmSoapClient {
  private readonly logger = new Logger('RmSoap');
  private readonly baseUrl: string;
  private readonly user: string;
  private readonly pass: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config.get<string>('rm.baseUrl') || '';
    this.user = this.config.get<string>('rm.user') || '';
    this.pass = this.config.get<string>('rm.pass') || '';
  }

  async saveRecord(
    coligada: number,
    dataServer: string,
    payloadXml: string,
    usuario: string,
  ): Promise<string> {
    if (!this.baseUrl) throw new Error('RM_BASE_URL não configurada');
    const user = usuario || 'service_middleware';
    const envelope =
      `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tot="${SOAP_NS}">` +
      `<soap:Body><tot:SaveRecord>` +
      `<tot:DataServerName>${escapeXml(dataServer)}</tot:DataServerName>` +
      `<tot:XML><![CDATA[${payloadXml}]]></tot:XML>` +
      `<tot:Contexto>CODCOLIGADA=${coligada};CODSISTEMA=T;CODUSUARIO=${escapeXml(user)}</tot:Contexto>` +
      `</tot:SaveRecord></soap:Body></soap:Envelope>`;

    return this.callSoap(
      envelope,
      `"${SOAP_NS}IwsDataServer/SaveRecord"`,
      coligada,
      'SaveRecordResult',
    );
  }

  async readView(
    coligada: number,
    dataServer: string,
    filtro: string,
    usuario: string,
  ): Promise<string> {
    if (!this.baseUrl) throw new Error('RM_BASE_URL não configurada');
    const user = usuario || 'service_middleware';
    const envelope =
      `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tot="${SOAP_NS}">` +
      `<soap:Body><tot:ReadView>` +
      `<tot:DataServerName>${escapeXml(dataServer)}</tot:DataServerName>` +
      `<tot:Filtro>${escapeXml(filtro)}</tot:Filtro>` +
      `<tot:Contexto>CODCOLIGADA=${coligada};CODSISTEMA=T;CODUSUARIO=${escapeXml(user)}</tot:Contexto>` +
      `</tot:ReadView></soap:Body></soap:Envelope>`;

    return this.callSoap(
      envelope,
      `"${SOAP_NS}IwsDataServer/ReadView"`,
      coligada,
      'ReadViewResult',
    );
  }

  private async callSoap(
    envelope: string,
    soapAction: string,
    coligada: number,
    resultTag: string,
  ): Promise<string> {
    const endpoint = `${this.baseUrl}/wsDataServer/IwsDataServer`;
    try {
      const resp = await axios.post(endpoint, envelope, {
        timeout: TIMEOUT_MS,
        auth: this.user ? { username: this.user, password: this.pass } : undefined,
        headers: {
          'Content-Type': 'text/xml; charset=utf-8',
          SOAPAction: soapAction,
          CODCOLIGADA: String(coligada),
        },
        validateStatus: () => true,
        responseType: 'text',
        transformResponse: [(d) => d],
      });

      const corpo = String(resp.data ?? '');
      const resultRe = new RegExp(
        `<${resultTag}>([\\s\\S]*?)</${resultTag}>`,
      );
      const m = resultRe.exec(corpo);
      if (m) return unescapeXml(m[1].trim());

      const fault = /<faultstring[^>]*>([\s\S]*?)<\/faultstring>/.exec(corpo);
      if (fault) throw new Error(unescapeXml(fault[1].trim()));

      if (resp.status >= 400) {
        throw new Error(`RM retornou HTTP ${resp.status}: ${corpo.slice(0, 800)}`);
      }
      throw new Error(`resposta SOAP sem ${resultTag}: ${corpo.slice(0, 800)}`);
    } catch (err) {
      if (axios.isAxiosError(err) && !err.response) {
        this.logger.error(`Falha de rede SOAP: ${err.message}`);
        throw new Error(`erro ao chamar RM: ${err.message}`);
      }
      throw err;
    }
  }
}
