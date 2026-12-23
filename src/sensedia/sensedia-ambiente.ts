export type AmbienteSensedia = 'producao' | 'homologacao' | 'desconhecido';

export interface InfoAmbienteSensedia {
  ambiente: AmbienteSensedia;
  /** Texto curto para Swagger e logs, ex.: "PRODUÇÃO". */
  rotulo: string;
  baseUrl: string;
}

/** Descobre o ambiente pelo sufixo de SENSEDIA_BASE_URL (/prd ou /hom). */
export function ambienteSensedia(
  baseUrl: string | undefined,
): InfoAmbienteSensedia {
  const url = (baseUrl || '').trim().replace(/\/+$/, '');
  const sufixo = url.split('/').pop()?.toLowerCase() ?? '';
  if (sufixo === 'prd') {
    return { ambiente: 'producao', rotulo: 'PRODUÇÃO', baseUrl: url };
  }
  if (sufixo === 'hom') {
    return { ambiente: 'homologacao', rotulo: 'HOMOLOGAÇÃO', baseUrl: url };
  }
  return {
    ambiente: 'desconhecido',
    rotulo: url ? 'NÃO IDENTIFICADO' : 'NÃO CONFIGURADO',
    baseUrl: url,
  };
}

function linhaAmbiente(variavel: string, info: InfoAmbienteSensedia): string {
  const link = info.baseUrl ? `[${info.baseUrl}](${info.baseUrl})` : '(vazio)';
  let aviso: string;
  if (info.ambiente === 'producao') {
    aviso =
      '🔴 **PRODUÇÃO** (gravações no RM de produção)';
  } else if (info.ambiente === 'homologacao') {
    aviso = '🟢 **HOMOLOGAÇÃO**';
  } else {
    aviso = `⚠️ **${info.rotulo}**`;
  }
  return `- ${variavel}: ${link} ${aviso}`;
}

export function descricaoAmbienteSwagger(
  info: InfoAmbienteSensedia,
  asoBackend: string,
  alya = ambienteSensedia(undefined),
): string {
  return [
    '**Ambientes Sensedia**',
    '',
    linhaAmbiente('SENSEDIA_BASE_URL', info),
    linhaAmbiente('SENSEDIA_ALYA_BASE_URL', alya),
    `- ASO_BACKEND: **${asoBackend}**` +
      (asoBackend === 'sensedia'
        ? ' (o ASO usa o gateway indicado pelo parâmetro empresa)'
        : ' (o ASO grava pelo SOAP direto, RM_BASE_URL)'),
  ].join('\n');
}
