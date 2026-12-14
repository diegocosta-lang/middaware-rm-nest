import { buildConsultasXml, buildExamesXml, maxCodConsultaPront } from './xml.builder';
import { ItemDto } from './dto/aso.dto';

const sample: ItemDto[] = [
  {
    codpessoa: 8581,
    chapa: '0001234',
    consulta: {
      data: '2026-10-27T00:00:00',
      dataaso: '2026-10-27T00:00:00',
      codconsultapront: '11',
      apto: 1,
      codtipoconsulta: '00004',
      codtipoconsultaesocial: 'P',
      tipo: 1,
      codmedico: 6187,
      nomemedico: 'RODRIGO',
      regconselho: '6187',
      codentidade: '000848',
    },
    exames: [
      { codexame: '0295', resultnormal: 0, codprocedimento: '0387' },
      { codexame: '0296', resultnormal: 0 },
    ],
  },
];

describe('xml.builder', () => {
  it('monta consulta com IDCONSULTA=-1', () => {
    const xml = buildConsultasXml(sample, 1);
    expect(xml).toContain('<IDCONSULTA>-1</IDCONSULTA>');
    expect(xml).toContain('<CODPESSOA>8581</CODPESSOA>');
    expect(xml).toContain('<CHAPA>0001234</CHAPA>');
    expect(xml).toContain('<CODCONSULTAPRONT>11</CODCONSULTAPRONT>');
  });

  it('monta exames com IDCONSULTA do passo 1', () => {
    const xml = buildExamesXml(sample, 1, ['179438']);
    expect(xml).toContain('<IDCONSULTA>179438</IDCONSULTA>');
    expect(xml).toContain('<CODEXAME>0295</CODEXAME>');
    expect((xml.match(/<VEXAMESPRONT>/g) || []).length).toBe(2);
  });

  it('maxCodConsultaPront pega o maior', () => {
    const xml =
      '<x><CODCONSULTAPRONT>2</CODCONSULTAPRONT><CODCONSULTAPRONT>10</CODCONSULTAPRONT><CODCONSULTAPRONT>1</CODCONSULTAPRONT></x>';
    expect(maxCodConsultaPront(xml)).toBe(10);
    expect(maxCodConsultaPront('')).toBe(0);
  });
});
