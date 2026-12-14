import { parseExamesPk } from './pk-parse';

describe('parseExamesPk', () => {
  it('remove &#xD; / CR do PK do RM', () => {
    const res =
      '1;53276;186019;0295;04/10/2026 00:00:00&#xD;\n1;53276;186019;0530;04/10/2026 00:00:00';
    const exames = parseExamesPk(res);
    expect(exames).toHaveLength(2);
    expect(exames[0].dataexame).toBe('04/10/2026 00:00:00');
    expect(exames[0].raw_pk).toBe('1;53276;186019;0295;04/10/2026 00:00:00');
    expect(exames[0].dataexame).not.toContain('&#xD');
    expect(exames[0].raw_pk).not.toContain('\r');
  });
});
