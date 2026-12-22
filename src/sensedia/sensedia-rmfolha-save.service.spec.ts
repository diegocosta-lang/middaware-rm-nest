import {
  BadGatewayException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import axios from 'axios';
import { SensediaAuthService } from './sensedia-auth.service';
import { SensediaRmFolhaService } from './sensedia-rmfolha.service';

jest.mock('axios');
const post = axios.post as jest.Mock;

function makeService() {
  const auth = {
    getBaseUrl: jest.fn(() => 'https://api.example.com/prd'),
    getAuthorizationHeader: jest.fn(async (force?: boolean) =>
      force ? 'Bearer novo' : 'Bearer t1',
    ),
    invalidateToken: jest.fn(),
  };
  return {
    auth,
    svc: new SensediaRmFolhaService(auth as unknown as SensediaAuthService),
  };
}

const exame = (IDCONSULTA: number) => ({
  CODCOLIGADA: 1,
  CODPESSOA: 1784,
  IDCONSULTA,
  CODEXAME: '0031',
  DATAEXAME: '2026-12-16T00:00:00',
  CODENTIDADE: '0000000000000292',
  TIPOEXAME: 'P',
  RESULTNORMAL: 1,
  APTO: 1,
  ATIVOOCUPACIONAL: 1,
  CID: '',
  CODPROCEDIMENTO: '0295',
  EXAMEREFERENCIAL: 1,
});

/** Resposta real da Sensedia: quebra de linha crua dentro da string e vírgula no final. */
const RESPOSTA_REAL =
  '{\n\t"SaveRecordResponse": {\n\t\t"SaveRecordResult": "1;1784;143471;0031;16/12/2026 00:00:00\n1;1784;143472;0031;16/12/2026 00:00:00"\n\t}\n},';

describe('3) SaveRecord — exames (salvarExamesPront)', () => {
  beforeEach(() => post.mockReset());

  it('envia o array no corpo com headers fixos e Bearer token', async () => {
    post.mockResolvedValue({ data: RESPOSTA_REAL });
    const { svc } = makeService();
    const lote = [exame(143471), exame(143472)];

    await svc.salvarExamesPront(lote);

    expect(post).toHaveBeenCalledTimes(1);
    const [url, body, config] = post.mock.calls[0];
    expect(url).toBe('https://api.example.com/prd/rmfolha/v1/saverecord');
    expect(body).toBe(lote);
    expect(config.headers).toEqual({
      'Content-Type': 'application/json',
      DataServerName: 'SmtExamesProntPessoaData',
      Contexto: 'CODSISTEMA=P;CODCOLIGADA=0;CODUSUARIO=totvs.rm.tbc',
      Authorization: 'Bearer t1',
      Accept: 'application/json',
    });
  });

  it('interpreta a resposta real (JSON inválido da Sensedia) em chaves', async () => {
    post.mockResolvedValue({ data: RESPOSTA_REAL });
    const { svc } = makeService();

    await expect(
      svc.salvarExamesPront([exame(143471), exame(143472)]),
    ).resolves.toEqual({
      status: 'ok',
      dataServerName: 'SmtExamesProntPessoaData',
      total: 2,
      chaves: [
        {
          chave: '1;1784;143471;0031;16/12/2026 00:00:00',
          CODCOLIGADA: 1,
          CODPESSOA: 1784,
          IDCONSULTA: 143471,
          CODEXAME: '0031',
          DATAEXAME: '16/12/2026 00:00:00',
        },
        {
          chave: '1;1784;143472;0031;16/12/2026 00:00:00',
          CODCOLIGADA: 1,
          CODPESSOA: 1784,
          IDCONSULTA: 143472,
          CODEXAME: '0031',
          DATAEXAME: '16/12/2026 00:00:00',
        },
      ],
    });
  });

  it('aceita a resposta já convertida pelo axios (JSON válido, \\r\\n)', async () => {
    post.mockResolvedValue({
      data: {
        SaveRecordResponse: {
          SaveRecordResult: '1;1784;143471;0031;16/12/2026 00:00:00\r\n',
        },
      },
    });
    const { svc } = makeService();
    const r = await svc.salvarExamesPront([exame(143471)]);
    expect(r.total).toBe(1);
    expect(r.chaves?.[0].IDCONSULTA).toBe(143471);
  });

  it('dry_run não chama a API', async () => {
    const { svc, auth } = makeService();
    const lote = [exame(143471)];

    await expect(svc.salvarExamesPront(lote, true)).resolves.toEqual({
      status: 'dry_run',
      dataServerName: 'SmtExamesProntPessoaData',
      total: 1,
      registros: lote,
    });
    expect(post).not.toHaveBeenCalled();
    expect(auth.getAuthorizationHeader).not.toHaveBeenCalled();
  });

  it('mensagem de erro do RM vira 422 com o detalhe', async () => {
    post.mockResolvedValue({
      data: {
        SaveRecordResponse: {
          SaveRecordResult: 'Violação de chave primária\r\n=====\r\nat RM...',
        },
      },
    });
    const { svc } = makeService();
    const erro = await svc
      .salvarExamesPront([exame(143471)])
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(UnprocessableEntityException);
    expect((erro as UnprocessableEntityException).getResponse()).toMatchObject({
      detalhe: expect.stringContaining('Violação de chave'),
    });
  });

  it('em 401 renova o token e repete uma vez', async () => {
    post
      .mockRejectedValueOnce({ response: { status: 401 }, message: '401' })
      .mockResolvedValueOnce({ data: RESPOSTA_REAL });
    const { svc, auth } = makeService();

    await expect(
      svc.salvarExamesPront([exame(143471), exame(143472)]),
    ).resolves.toMatchObject({ status: 'ok', total: 2 });
    expect(auth.invalidateToken).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][2].headers.Authorization).toBe('Bearer novo');
  });

  it('outros erros HTTP não repetem a gravação e viram 502 com detalhe', async () => {
    post.mockRejectedValue({
      response: { status: 500, data: 'Erro interno no RM' },
      message: 'Request failed with status code 500',
    });
    const { svc } = makeService();
    const erro = await svc
      .salvarExamesPront([exame(143471)])
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(BadGatewayException);
    expect((erro as BadGatewayException).getResponse()).toMatchObject({
      http_status: 500,
      detalhe: 'Erro interno no RM',
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('valida o corpo antes de chamar a API', async () => {
    const { svc } = makeService();
    for (const corpo of [
      undefined,
      {},
      [],
      [1],
      [{}],
      [exame(1), 'x'],
      Array.from({ length: 501 }, () => exame(1)),
    ]) {
      await expect(svc.salvarExamesPront(corpo)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    expect(post).not.toHaveBeenCalled();
  });
});

const consulta = (DATACONSULTA: string) => ({
  CODCOLIGADA: 1,
  CODCONSULTAPRONT: 1,
  IDCONSULTA: -1,
  CODPESSOA: 1784,
  CODMEDICO: 2,
  DATACONSULTA,
  APTO: 1,
  NOME: 'NOME',
  CODTIPOCONSULTA: '7',
  TIPO: 1,
  CODTIPOCONSULTAESOCIAL: 'P',
});

describe('2) SaveRecord — consulta (salvarConsultasPront)', () => {
  beforeEach(() => post.mockReset());

  it('envia para SmtConsultasProntData e devolve o IDCONSULTA gerado', async () => {
    post.mockResolvedValue({
      data: '{\n\t"SaveRecordResponse": {\n\t\t"SaveRecordResult": "1;143471\n1;143472"\n\t}\n},',
    });
    const { svc } = makeService();
    const lote = [
      consulta('2026-12-16T11:42:00'),
      consulta('2026-12-17T11:42:00'),
    ];

    await expect(svc.salvarConsultasPront(lote)).resolves.toEqual({
      status: 'ok',
      dataServerName: 'SmtConsultasProntData',
      total: 2,
      chaves: [
        { chave: '1;143471', CODCOLIGADA: 1, IDCONSULTA: 143471 },
        { chave: '1;143472', CODCOLIGADA: 1, IDCONSULTA: 143472 },
      ],
    });
    const [url, body, config] = post.mock.calls[0];
    expect(url).toBe('https://api.example.com/prd/rmfolha/v1/saverecord');
    expect(body).toBe(lote);
    expect(config.headers).toMatchObject({
      'Content-Type': 'application/json',
      DataServerName: 'SmtConsultasProntData',
      Contexto: 'CODSISTEMA=P;CODCOLIGADA=0;CODUSUARIO=totvs.rm.tbc',
      Authorization: 'Bearer t1',
    });
  });

  it('dry_run não chama a API', async () => {
    const { svc } = makeService();
    await expect(
      svc.salvarConsultasPront([consulta('2026-12-16T11:42:00')], true),
    ).resolves.toMatchObject({
      status: 'dry_run',
      dataServerName: 'SmtConsultasProntData',
      total: 1,
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('erro do RM vira 422', async () => {
    post.mockResolvedValue({
      data: {
        SaveRecordResponse: { SaveRecordResult: 'Médico não encontrado' },
      },
    });
    const { svc } = makeService();
    await expect(
      svc.salvarConsultasPront([consulta('2026-12-16T11:42:00')]),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
