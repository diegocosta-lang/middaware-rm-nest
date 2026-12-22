import { AxiosError } from 'axios';

/** Códigos do Node para certificado TLS não confiável. */
const ERROS_CERTIFICADO = new Set([
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_GET_ISSUER_CERT',
  'CERT_UNTRUSTED',
  'CERT_HAS_EXPIRED',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

/** Mostra só o início e o fim de um identificador (ex.: client_id). */
export function mascarar(valor: string): string {
  if (!valor) return '(vazio)';
  return valor.length <= 8
    ? '***'
    : `${valor.slice(0, 4)}...${valor.slice(-4)}`;
}

/** Informa o proxy HTTP(S) das variáveis de ambiente (que o axios usa), sem credenciais. */
export function descreverProxy(url: string): string {
  const https = url.toLowerCase().startsWith('https:');
  const bruto = https
    ? process.env.HTTPS_PROXY || process.env.https_proxy || ''
    : process.env.HTTP_PROXY || process.env.http_proxy || '';
  if (!bruto) return 'sem proxy';
  try {
    const p = new URL(bruto);
    const noProxy = process.env.NO_PROXY || process.env.no_proxy || '';
    return `via proxy ${p.protocol}//${p.host}${noProxy ? ` (NO_PROXY=${noProxy})` : ''}`;
  } catch {
    return 'via proxy (valor inválido em HTTPS_PROXY/HTTP_PROXY)';
  }
}

/** Código do erro (ex.: SELF_SIGNED_CERT_IN_CHAIN, ECONNREFUSED), quando houver. */
export function codigoErro(err: unknown): string | undefined {
  const e = err as AxiosError & { cause?: { code?: string } };
  return e?.cause?.code || e?.code || undefined;
}

/** Texto para o log: código, mensagem e dica quando o problema é certificado. */
export function descreverErroRede(err: unknown): string {
  const codigo = codigoErro(err);
  const msg = (err as Error)?.message || String(err);
  let texto = codigo && !msg.includes(codigo) ? `[${codigo}] ${msg}` : msg;
  if (codigo && ERROS_CERTIFICADO.has(codigo)) {
    const extra = process.env.NODE_EXTRA_CA_CERTS;
    texto +=
      ' | Certificado HTTPS não confiável: normalmente um proxy/antivírus corporativo inspecionando o tráfego. ' +
      'Exporte o certificado raiz da empresa (.pem/.crt) e defina NODE_EXTRA_CA_CERTS com o caminho dele antes de iniciar a aplicação' +
      (extra
        ? ` (NODE_EXTRA_CA_CERTS atual: ${extra})`
        : ' (NODE_EXTRA_CA_CERTS não definida)');
  }
  return texto;
}
