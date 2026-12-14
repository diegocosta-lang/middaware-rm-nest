import { ItemDto } from './dto/aso.dto';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function campo(nome: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '';
  return `<${nome}>${escapeXml(String(valor))}</${nome}>`;
}

function derefInt(v: number | undefined, def: number): number {
  return v === undefined || v === null ? def : v;
}

export function buildConsultasXml(lote: ItemDto[], coligada: number): string {
  let xml = '<SmtConsultasPront>';
  for (const item of lote) {
    const c = item.consulta;
    xml += '<VCONSULTASPRONT>';
    xml += campo('CODCOLIGADA', coligada);
    xml += '<IDCONSULTA>-1</IDCONSULTA>';
    xml += campo('CODPESSOA', item.codpessoa);
    xml += campo('CHAPA', item.chapa);
    xml += campo('CODCONSULTAPRONT', c.codconsultapront);
    xml += campo('DATACONSULTA', c.data);
    xml += campo('HORACONSULTA', c.horaconsulta);
    xml += campo('APTO', derefInt(c.apto, 1));
    xml += campo('CODTIPOCONSULTA', c.codtipoconsulta);
    xml += campo('CODTIPOCONSULTAESOCIAL', c.codtipoconsultaesocial);
    xml += campo('TIPO', derefInt(c.tipo, 1));
    xml += campo('CODMEDICO', c.codmedico);
    xml += campo('NOMEMEDICO', c.nomemedico);
    xml += campo('REGCONSELHO', c.regconselho);
    xml += campo('CODENTIDADE', c.codentidade);
    xml += campo('DATAASO', c.dataaso);
    xml += campo('CODSECAODEST', c.codsecaodest);
    xml += campo('CODFUNCAODEST', c.codfuncaodest);
    xml += campo('CODPOSTODEST', c.codpostodest);
    xml += campo('CODLOCALTRABDEST', c.codlocaltrabdest);
    xml += campo('DATAMUD', c.datamud);
    xml += campo('OBSERVACAO', c.observacao);
    xml += '</VCONSULTASPRONT>';
  }
  xml += '</SmtConsultasPront>';
  return xml;
}

export function buildExamesXml(
  lote: ItemDto[],
  coligada: number,
  ids: string[],
): string {
  let xml = '<SmtExamesProntPessoa>';
  for (let i = 0; i < lote.length; i++) {
    const item = lote[i];
    const idConsulta = ids[i] || '';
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

      xml += '<VEXAMESPRONT>';
      xml += campo('CODCOLIGADA', coligada);
      xml += campo('CODPESSOA', item.codpessoa);
      xml += campo('IDCONSULTA', idConsulta);
      xml += campo('CODEXAME', e.codexame);
      xml += campo('DATAEXAME', dataExame);
      xml += campo('CODENTIDADE', codEntidade);
      xml += campo('TIPOEXAME', tipoExame);
      xml += campo('RESULTNORMAL', derefInt(e.resultnormal, 0));
      xml += campo('APTO', apto);
      xml += campo('ATIVOOCUPACIONAL', derefInt(e.ativoocupacional, 1));
      xml += campo('CID', e.cid);
      xml += campo('CODPROCEDIMENTO', e.codprocedimento);
      xml += campo('EXAMEREFERENCIAL', e.examereferencial);
      xml += campo('TIPOANORMALIDADE', e.tipoanormalidade);
      xml += campo('DESCANORMAL', e.descanormal);
      xml += campo('CODLAUDOEXAME', e.codlaudoexame);
      xml += campo('OBSERVACAO', e.observacao);
      xml += '</VEXAMESPRONT>';
    }
  }
  xml += '</SmtExamesProntPessoa>';
  return xml;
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
