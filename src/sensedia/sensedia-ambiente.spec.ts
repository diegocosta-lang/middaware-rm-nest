import {
  ambienteSensedia,
  descricaoAmbienteSwagger,
} from './sensedia-ambiente';

describe('ambienteSensedia', () => {
  it('identifica produção e homologação pelo sufixo', () => {
    expect(ambienteSensedia('https://api.x.com/prd').ambiente).toBe('producao');
    expect(ambienteSensedia(' https://api.x.com/PRD/ ').ambiente).toBe(
      'producao',
    );
    expect(ambienteSensedia('https://api.x.com/hom').ambiente).toBe(
      'homologacao',
    );
  });

  it('marca sufixo desconhecido ou vazio', () => {
    expect(ambienteSensedia('https://api.x.com/dev').rotulo).toBe(
      'NÃO IDENTIFICADO',
    );
    expect(ambienteSensedia('').rotulo).toBe('NÃO CONFIGURADO');
  });

  it('monta o aviso do Swagger com o link', () => {
    const txt = descricaoAmbienteSwagger(
      ambienteSensedia('https://api.x.com/prd'),
      'sensedia',
    );
    expect(txt).toContain('PRODUÇÃO');
    expect(txt).toContain('[https://api.x.com/prd](https://api.x.com/prd)');
  });
});
