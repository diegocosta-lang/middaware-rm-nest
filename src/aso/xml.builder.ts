import { ItemDto } from './dto/aso.dto';

/** Um registro do RM: campos na ordem em que vão para o XML/JSON. */
export type Registro = Record<string, string | number>;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Monta um registro ignorando campos vazios (null, undefined ou ''). */
function registro(campos: [string, unknown][]): Registro {
  const r: Registro = {};
  for (const [nome, valor] of campos) {
    if (valor === null || valor === undefined || valor === '') continue;
    r[nome] = typeof valor === 'number' ? valor : String(valor);
  }
  return r;
}

function derefInt(v: number | undefined, def: number): number {
  return v === undefined || v === null ? def : v;
}

/** "5" -> 5 (só inteiros sem zero à esquerda; "0031" continua texto). */
function inteiroSePossivel(v: string | undefined): string | number | undefined {
  return v !== undefined && /^(0|-?[1-9]\d*)$/.test(v) ? Number(v) : v;
}

/** Registros de VCONSULTASPRONT (DataServer SmtConsultasProntData). */
export function buildConsultasRows(
  lote: ItemDto[],
  coligada: number,
): Registro[] {
  return lote.map((item) => {
    const c = item.consulta;
    return registro([
      ['CODCOLIGADA', coligada],
      ['IDCONSULTA', -1],
      ['CODPESSOA', item.codpessoa],
      ['CHAPA', item.chapa],
      ['CODCONSULTAPRONT', inteiroSePossivel(c.codconsultapront)],
      ['DATACONSULTA', c.data],
      ['HORACONSULTA', c.horaconsulta],
      ['APTO', derefInt(c.apto, 1)],
      ['CODTIPOCONSULTA', c.codtipoconsulta],
      ['CODTIPOCONSULTAESOCIAL', c.codtipoconsultaesocial],
      ['TIPO', derefInt(c.tipo, 1)],
      ['CODMEDICO', c.codmedico],
      ['NOMEMEDICO', c.nomemedico],
      ['REGCONSELHO', c.regconselho],
      ['CODENTIDADE', c.codentidade],
      ['DATAASO', c.dataaso],
      ['CODSECAODEST', c.codsecaodest],
      ['CODFUNCAODEST', c.codfuncaodest],
      ['CODPOSTODEST', c.codpostodest],
      ['CODLOCALTRABDEST', c.codlocaltrabdest],
      ['DATAMUD', c.datamud],
      ['OBSERVACAO', c.observacao],
    ]);
  });
}

/** Registros de VEXAMESPRONT (DataServer SmtExamesProntPessoaData), com o IDCONSULTA do passo anterior. */
export function buildExamesRows(
  lote: ItemDto[],
  coligada: number,
  ids: string[],
): Registro[] {
  const rows: Registro[] = [];
  for (let i = 0; i < lote.length; i++) {
    const item = lote[i];
    const idConsulta = inteiroSePossivel(ids[i] || '');
    const c = item.consulta;
    for (const e of item.exames) {
      const dataExame = e.data || c.data;
      const codEntidade = e.codentidade || c.codentidade;
      const tipoExame = e.tipoexame ?? c.codtipoconsultaesocial;
      let apto = e.apto;
      if (apto === undefined || apto === null) {
        if (c.apto === 1) apto = 1;
        else if (c.apto === 2) apto = 0;
        else apto = 1;
      }

      rows.push(
        registro([
          ['CODCOLIGADA', coligada],
          ['CODPESSOA', item.codpessoa],
          ['IDCONSULTA', idConsulta],
          ['CODEXAME', e.codexame],
          ['DATAEXAME', dataExame],
          ['CODENTIDADE', codEntidade],
          ['TIPOEXAME', tipoExame],
          ['RESULTNORMAL', derefInt(e.resultnormal, 0)],
          ['APTO', apto],
          ['ATIVOOCUPACIONAL', derefInt(e.ativoocupacional, 1)],
          ['CID', e.cid],
          ['CODPROCEDIMENTO', e.codprocedimento],
          ['EXAMEREFERENCIAL', e.examereferencial],
          ['TIPOANORMALIDADE', e.tipoanormalidade],
          ['DESCANORMAL', e.descanormal],
          ['CODLAUDOEXAME', e.codlaudoexame],
          ['OBSERVACAO', e.observacao],
        ]),
      );
    }
  }
  return rows;
}

/** Serializa registros no XML do SaveRecord (SOAP). */
export function rowsToXml(
  raiz: string,
  linha: string,
  rows: Registro[],
): string {
  let xml = `<${raiz}>`;
  for (const r of rows) {
    xml += `<${linha}>`;
    for (const [nome, valor] of Object.entries(r)) {
      xml += `<${nome}>${escapeXml(String(valor))}</${nome}>`;
    }
    xml += `</${linha}>`;
  }
  xml += `</${raiz}>`;
  return xml;
}

export function buildConsultasXml(lote: ItemDto[], coligada: number): string {
  return rowsToXml(
    'SmtConsultasPront',
    'VCONSULTASPRONT',
    buildConsultasRows(lote, coligada),
  );
}

export function buildExamesXml(
  lote: ItemDto[],
  coligada: number,
  ids: string[],
): string {
  return rowsToXml(
    'SmtExamesProntPessoa',
    'VEXAMESPRONT',
    buildExamesRows(lote, coligada, ids),
  );
}

export function maxCodConsultaPront(xml: string): number {
  const re = /<CODCONSULTAPRONT>([^<]*)<\/CODCONSULTAPRONT>/gi;
  let max = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const n = parseInt(m[1].trim(), 10);
    if (!Number.isNaN(n) && n > max) max = n;
  }
  return max;
}
