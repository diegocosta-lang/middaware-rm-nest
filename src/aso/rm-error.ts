export function cleanRmMessage(raw: string): string {
  let s = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!s) return s;

  const patterns = [
    /\n[ \t]*em[ \t]+[\w.]+\./m,
    /\n[ \t]*at[ \t]+[\w.]+\./m,
    /\n[ \t]*={5,}[ \t]*/m,
  ];
  let cut = s.length;
  for (const re of patterns) {
    const m = re.exec(s);
    if (m && m.index !== undefined && m.index < cut) cut = m.index;
  }
  s = s.slice(0, cut).trim().replace(/\n{3,}/g, '\n\n');
  return s;
}

function rmHint(cleaned: string, step: string): string {
  const low = cleaned.toLowerCase();
  if (low.includes('chave estrangeira') || low.includes('foreign key')) {
    return step === 'exames'
      ? 'Algum código do exame não existe no cadastro do RM (codexame, cid, codprocedimento ou codentidade)'
      : 'Algum código da consulta não existe no cadastro do RM (codpessoa, codmedico, codentidade ou codtipoconsulta)';
  }
  if (
    low.includes('chave primária') ||
    low.includes('primary key') ||
    low.includes('duplicate')
  ) {
    return 'Registro já existe (mesma chave)';
  }
  return '';
}

export function describeRmError(
  step: string,
  raw: string,
): { message: string; rmMessage: string } {
  let rmMessage = cleanRmMessage(raw);
  let message =
    step === 'exames'
      ? 'Consulta(s) criadas, mas o RM rejeitou o(s) exame(s)'
      : step === 'consultas'
        ? 'RM rejeitou a(s) consulta(s)'
        : 'O RM rejeitou a operação';
  const hint = rmHint(rmMessage, step);
  if (hint) message += `. ${hint}`;
  if (!rmMessage) rmMessage = raw.trim();
  return { message, rmMessage };
}
