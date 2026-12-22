import { empresaAtual } from './empresa';
import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError } from 'axios';
import {
  codigoErro,
  descreverErroRede,
  descreverProxy,
  mascarar,
} from './http-log';

const TOKEN_PATH = '/oauth2/v1/access-token';
const TIMEOUT_MS = 30_000;
/** Renova o token antes de expirar: 5 min ou 10% da validade (o que for menor). */
const MAX_REFRESH_MARGIN_MS = 5 * 60_000;

export interface SensediaTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface CachedToken {
  accessToken: string;
  tokenType: string;
  /** Momento (epoch ms) a partir do qual o token deve ser renovado. */
  refreshAt: number;
}

/**
 * Obtém e reaproveita o token OAuth2 (client_credentials) da API Sensedia.
 *
 * - Cache em memória: o token é reutilizado até perto de expirar.
 * - Chamadas simultâneas compartilham a mesma requisição de token.
 * - Use `invalidateToken()` quando a API devolver 401, para forçar um novo token.
 */
@Injectable()
export class SensediaAuthService {
  private readonly logger = new Logger('SensediaAuth');
  private readonly tokens: Record<
    'egtc' | 'alya',
    {
      cached?: CachedToken | null;
      inFlight?: Promise<CachedToken> | null;
    }
  > = { egtc: {}, alya: {} };

  private get state() {
    return this.tokens[empresaAtual()];
  }

  private setting(key: string): string {
    const prefix = empresaAtual() === 'alya' ? 'sensedia.alya' : 'sensedia';
    return this.config.get<string>(prefix + '.' + key) || '';
  }

  constructor(private readonly config: ConfigService) {}

  /** Retorna o access_token válido (do cache ou recém-obtido). */
  async getAccessToken(forceRefresh = false): Promise<string> {
    if (
      !forceRefresh &&
      this.state.cached &&
      Date.now() < this.state.cached.refreshAt
    ) {
      return this.state.cached.accessToken;
    }
    if (forceRefresh) this.state.cached = null;

    if (!this.state.inFlight) {
      this.state.inFlight = this.requestToken().finally(() => {
        this.state.inFlight = null;
      });
    }
    const token = await this.state.inFlight;
    return token.accessToken;
  }

  /** Valor pronto para o header Authorization (ex.: "Bearer abc..."). */
  async getAuthorizationHeader(forceRefresh = false): Promise<string> {
    const accessToken = await this.getAccessToken(forceRefresh);
    const tokenType = this.state.cached?.tokenType || 'Bearer';
    return `${tokenType} ${accessToken}`;
  }

  /** Descarta o token em cache (ex.: após um 401 da API Sensedia). */
  invalidateToken(): void {
    this.state.cached = null;
  }

  /** URL base da API Sensedia (ex.: https://api.sensedia.com.br/prd), para os demais recursos. */
  getBaseUrl(): string {
    return this.setting('baseUrl');
  }

  private async requestToken(): Promise<CachedToken> {
    const baseUrl = this.getBaseUrl();
    const clientId = this.setting('clientId');
    const clientSecret = this.setting('clientSecret');
    if (!baseUrl || !clientId || !clientSecret) {
      throw new BadGatewayException(
        'Integração Sensedia não configurada para ' + empresaAtual(),
      );
    }

    const url = `${baseUrl}${TOKEN_PATH}`;
    this.logger.log(
      `Solicitando token Sensedia: POST ${url} (client_id ${mascarar(clientId)}, ${descreverProxy(url)})`,
    );

    try {
      const { data } = await axios.post<SensediaTokenResponse>(
        url,
        new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
        {
          auth: { username: clientId, password: clientSecret },
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          timeout: TIMEOUT_MS,
        },
      );

      if (!data?.access_token) {
        throw new Error('resposta sem access_token');
      }

      const expiresInMs = Math.max(Number(data.expires_in) || 0, 0) * 1000;
      const margin = Math.min(MAX_REFRESH_MARGIN_MS, expiresInMs * 0.1);
      const token: CachedToken = {
        accessToken: data.access_token,
        tokenType: data.token_type || 'Bearer',
        refreshAt: Date.now() + expiresInMs - margin,
      };
      this.state.cached = token;
      this.logger.log(`Token Sensedia obtido (expira em ${data.expires_in}s)`);
      return token;
    } catch (err) {
      const status = (err as AxiosError)?.response?.status;
      const codigo = codigoErro(err);
      this.logger.error(
        `Falha ao obter token Sensedia em POST ${url}${status ? ` (HTTP ${status})` : ''}: ${descreverErroRede(err)}`,
      );
      throw new BadGatewayException({
        status: 'error',
        error: 'Falha ao obter token de acesso na API Sensedia',
        url,
        ...(status ? { http_status: status } : {}),
        ...(codigo ? { codigo } : {}),
      });
    }
  }
}
