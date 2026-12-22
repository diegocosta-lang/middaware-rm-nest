import { BadGatewayException } from '@nestjs/common';
import { SensediaRmFolhaService } from '../sensedia/sensedia-rmfolha.service';
import {
  contextoAso,
  lerAsoBackend,
  SensediaAsoBackend,
  SoapAsoBackend,
} from './rm-backend';
import { RmSoapClient } from './rm-soap.client';

const consulta = {
  CODCOLIGADA: 1,
  IDCONSULTA: -1,
  CODPESSOA: 1784,
  CODCONSULTAPRONT: 5,
};
const exame = {
  CODCOLIGADA: 1,
  CODPESSOA: 1784,
  IDCONSULTA: 143471,
  CODEXAME: '0031',
};

describe('lerAsoBackend', () => {
  it('padrão soap; aceita sensedia; rejeita outros', () => {
    expect(lerAsoBackend(undefined)).toBe('soap');
    expect(lerAsoBackend(' Sensedia ')).toBe('sensedia');
    expect(() => lerAsoBackend('rest')).toThrow('ASO_BACKEND inválido');
  });
});

describe('SensediaAsoBackend', () => {
  function make() {
    const sensedia = {
      readView: jest.fn(),
      saveRecordBruto: jest.fn(),
    };
    return {
      sensedia,
      backend: new SensediaAsoBackend(
        sensedia as unknown as SensediaRmFolhaService,
      ),
    };
  }

  it('usa o mesmo Contexto do SOAP (CODSISTEMA=T, coligada e usuário)', () => {
    expect(contextoAso(1, 'service_middleware')).toBe(
      'CODCOLIGADA=1;CODSISTEMA=T;CODUSUARIO=service_middleware',
    );
  });

  it('último CODCONSULTAPRONT via readview', async () => {
    const { sensedia, backend } = make();
    sensedia.readView.mockResolvedValue([
      { CODCONSULTAPRONT: 2 },
      { CODCONSULTAPRONT: '4' },
      { CODCONSULTAPRONT: 3 },
      {},
    ]);
    await expect(backend.ultimoCodConsultaPront(1, 1784, 'u1')).resolves.toBe(
      4,
    );
    expect(sensedia.readView).toHaveBeenCalledWith(
      'SmtConsultasProntData',
      'CODCOLIGADA=1 AND CODPESSOA=1784',
      'CODCOLIGADA=1;CODSISTEMA=T;CODUSUARIO=u1',
    );
  });

  it('sem consultas -> 0', async () => {
    const { sensedia, backend } = make();
    sensedia.readView.mockResolvedValue([]);
    await expect(backend.ultimoCodConsultaPront(1, 1784, 'u1')).resolves.toBe(
      0,
    );
  });

  it('grava consultas e exames em JSON, devolvendo o resultado bruto', async () => {
    const { sensedia, backend } = make();
    sensedia.saveRecordBruto
      .mockResolvedValueOnce('1;143471')
      .mockResolvedValueOnce('Erro do RM: chave estrangeira');

    await expect(backend.salvarConsultas(1, [consulta], 'u1')).resolves.toBe(
      '1;143471',
    );
    // mensagem de erro do RM volta como texto (o AsoService trata como hoje)
    await expect(backend.salvarExames(1, [exame], 'u1')).resolves.toBe(
      'Erro do RM: chave estrangeira',
    );
    expect(sensedia.saveRecordBruto).toHaveBeenNthCalledWith(
      1,
      'SmtConsultasProntData',
      [consulta],
      'CODCOLIGADA=1;CODSISTEMA=T;CODUSUARIO=u1',
    );
    expect(sensedia.saveRecordBruto).toHaveBeenNthCalledWith(
      2,
      'SmtExamesProntPessoaData',
      [exame],
      'CODCOLIGADA=1;CODSISTEMA=T;CODUSUARIO=u1',
    );
  });

  it('falha de comunicação vira Error "erro ao chamar RM" com o detalhe', async () => {
    const { sensedia, backend } = make();
    sensedia.saveRecordBruto.mockRejectedValue(
      new BadGatewayException({
        status: 'error',
        error: 'Falha ao gravar SmtConsultasProntData na API Sensedia',
        codigo: 'SELF_SIGNED_CERT_IN_CHAIN',
      }),
    );
    await expect(backend.salvarConsultas(1, [consulta], 'u1')).rejects.toThrow(
      /^erro ao chamar RM via Sensedia: Falha ao gravar .* \| SELF_SIGNED_CERT_IN_CHAIN$/,
    );
  });
});

describe('SoapAsoBackend', () => {
  it('serializa em XML e chama o SOAP como antes', async () => {
    const soap = {
      saveRecord: jest.fn().mockResolvedValue('1;143471'),
      readView: jest
        .fn()
        .mockResolvedValue(
          '<CODCONSULTAPRONT>3</CODCONSULTAPRONT><CODCONSULTAPRONT>7</CODCONSULTAPRONT>',
        ),
    };
    const backend = new SoapAsoBackend(soap as unknown as RmSoapClient);

    await expect(backend.salvarConsultas(1, [consulta], 'u1')).resolves.toBe(
      '1;143471',
    );
    expect(soap.saveRecord).toHaveBeenCalledWith(
      1,
      'SmtConsultasProntData',
      '<SmtConsultasPront><VCONSULTASPRONT><CODCOLIGADA>1</CODCOLIGADA><IDCONSULTA>-1</IDCONSULTA>' +
        '<CODPESSOA>1784</CODPESSOA><CODCONSULTAPRONT>5</CODCONSULTAPRONT></VCONSULTASPRONT></SmtConsultasPront>',
      'u1',
    );
    await expect(backend.ultimoCodConsultaPront(1, 1784, 'u1')).resolves.toBe(
      7,
    );
  });
});

describe('normalizarDatas', () => {
  it('completa datas só com o dia e mantém o resto', () => {
    const { normalizarDatas } = jest.requireActual('./rm-backend');
    expect(
      normalizarDatas({
        DATAEXAME: '2026-12-16',
        DATACONSULTA: '2026-12-16T10:00:00',
        CODEXAME: '0031',
        IDCONSULTA: 143485,
      }),
    ).toEqual({
      DATAEXAME: '2026-12-16T00:00:00',
      DATACONSULTA: '2026-12-16T10:00:00',
      CODEXAME: '0031',
      IDCONSULTA: 143485,
    });
  });
});
