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

/** Bloco em Markdown para a descrição do Swagger. */
export function descricaoAmbienteSwagger(
  info: InfoAmbienteSensedia,
  asoBackend: string,
): string {
  const link = info.baseUrl ? `[${info.baseUrl}](${info.baseUrl})` : '(vazio)';
  let aviso: string;
  if (info.ambiente === 'producao') {
    aviso =
      '🔴 **Ambiente Sensedia: PRODUÇÃO**: as gravações (saverecord) vão para o RM de produção.';
  } else if (info.ambiente === 'homologacao') {
    aviso = '🟢 **Ambiente Sensedia: HOMOLOGAÇÃO**';
  } else {
    aviso = `⚠️ **Ambiente Sensedia: ${info.rotulo}** (esperado sufixo /prd ou /hom)`;
  }
  return [
    aviso,
    '',
    `- SENSEDIA_BASE_URL: ${link}`,
    `- ASO_BACKEND: **${asoBackend}**` +
      (asoBackend === 'sensedia'
        ? ' (o ASO grava por este ambiente Sensedia)'
        : ' (o ASO grava pelo SOAP direto, RM_BASE_URL)'),
  ].join('\n');
}
