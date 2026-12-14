export function unescapeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCharCode(Number.parseInt(dec, 10)),
    )
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Remove CR/LF residuais que o RM às vezes embute no PK. */
export function cleanPkField(value: string): string {
  return value.replace(/[\r\n]+/g, '').trim();
}

export function nonEmptyLines(s: string): string[] {
  return s
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

export function isSaveError(res: string): boolean {
  const lines = nonEmptyLines(res);
  if (lines.length === 0) return true;
  return lines.some((l) => !/^\d+;/.test(l.trim()));
}

export function parseConsultasPk(
  res: string,
  itens: { codpessoa: number; consulta: { codconsultapront?: string } }[],
) {
  const lines = nonEmptyLines(res);
  return lines.map((raw, i) => {
    const cleaned = cleanPkField(unescapeXml(raw));
    const parts = cleaned.split(';');
    return {
      codcoligada: parseInt(parts[0] || '0', 10) || 0,
      codpessoa: itens[i]?.codpessoa || 0,
      idconsulta: cleanPkField(parts[1] || ''),
      codconsultapront: itens[i]?.consulta?.codconsultapront,
      raw_pk: cleaned,
    };
  });
}

export function parseExamesPk(res: string) {
  return nonEmptyLines(res).map((raw) => {
    const cleaned = cleanPkField(unescapeXml(raw));
    const parts = cleaned.split(';');
    return {
      codcoligada: parseInt(parts[0] || '0', 10) || 0,
      codpessoa: parseInt(parts[1] || '0', 10) || 0,
      idconsulta: cleanPkField(parts[2] || ''),
      codexame: cleanPkField(parts[3] || ''),
      dataexame: cleanPkField(parts[4] || ''),
      raw_pk: cleaned,
    };
  });
}
