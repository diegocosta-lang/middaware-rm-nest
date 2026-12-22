import { BadGatewayException, BadRequestException } from '@nestjs/common';
import axios from 'axios';
import { SensediaAuthService } from './sensedia-auth.service';
import { SensediaRmFolhaService } from './sensedia-rmfolha.service';

jest.mock('axios');
const post = axios.post as jest.Mock;

function makeAuth() {
  return {
    getBaseUrl: jest.fn(() => 'https://api.example.com/prd'),
    getAuthorizationHeader: jest.fn(async (force?: boolean) =>
      force ? 'Bearer novo' : 'Bearer t1',
    ),
    invalidateToken: jest.fn(),
  };
}

const row = {
  CODCOLIGADA: 1,
  CODCONSULTAPRONT: 3,
  IDCONSULTA: 15668,
  CODPESSOA: 1784,
};

describe('1) ReadView — consultas (consultarConsultasPront)', () => {
  beforeEach(() => post.mockReset());

  it('chama o readview com token e headers fixos + filtro do codpessoa', async () => {
    post.mockResolvedValue({
      data: { ReadViewResponse: { ReadViewResult: [row] } },
    });
    const auth = makeAuth();
    const svc = new SensediaRmFolhaService(
      auth as unknown as SensediaAuthService,
    );

    await expect(svc.consultarConsultasPront(1784)).resolves.toMatchObject({
      codpessoa: 1784,
      total: 1,
      consultas: [row],
    });
    expect(post).toHaveBeenCalledWith(
      'https://api.example.com/prd/rmfolha/v1/readview',
      null,
      {
        headers: {
          Authorization: 'Bearer t1',
          DataServerName: 'SmtConsultasProntData',
          Contexto: 'CODSISTEMA=P;CODCOLIGADA=0;CODUSUARIO=totvs.rm.tbc',
          Filtro: 'CODCOLIGADA=1 AND CODPESSOA=1784',
          Accept: 'application/json',
        },
        timeout: 60000,
      },
    );
  });

  it('normaliza resultado único e vazio', async () => {
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    post.mockResolvedValueOnce({
      data: { ReadViewResponse: { ReadViewResult: row } },
    });
    await expect(svc.consultarConsultasPront(1)).resolves.toMatchObject({
      codpessoa: 1,
      total: 1,
      consultas: [row],
    });
    post.mockResolvedValueOnce({
      data: { ReadViewResponse: { ReadViewResult: null } },
    });
    await expect(svc.consultarConsultasPront(1)).resolves.toMatchObject({
      codpessoa: 1,
      total: 0,
      consultas: [],
    });
    post.mockResolvedValueOnce({ data: { ReadViewResponse: {} } });
    await expect(svc.consultarConsultasPront(1)).resolves.toMatchObject({
      codpessoa: 1,
      total: 0,
      consultas: [],
    });
  });

  it('aceita o JSON da Sensedia com vírgula sobrando no final (texto puro)', async () => {
    post.mockResolvedValue({
      data:
        JSON.stringify({ ReadViewResponse: { ReadViewResult: [row] } }) + ',\n',
    });
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    await expect(svc.consultarConsultasPront(1784)).resolves.toMatchObject({
      codpessoa: 1784,
      total: 1,
      consultas: [row],
    });
  });

  it('formato inesperado vira BadGateway (não retorna lista vazia)', async () => {
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    for (const data of ['<html>erro</html>', '', {}, { outro: 1 }]) {
      post.mockResolvedValueOnce({ data });
      await expect(svc.consultarConsultasPront(1784)).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    }
  });

  it('em 401 renova o token e repete uma vez', async () => {
    post
      .mockRejectedValueOnce({
        response: { status: 401 },
        message: 'Unauthorized',
      })
      .mockResolvedValueOnce({
        data: { ReadViewResponse: { ReadViewResult: [row] } },
      });
    const auth = makeAuth();
    const svc = new SensediaRmFolhaService(
      auth as unknown as SensediaAuthService,
    );

    await expect(svc.consultarConsultasPront(1784)).resolves.toMatchObject({
      codpessoa: 1784,
      total: 1,
      consultas: [row],
    });
    expect(auth.invalidateToken).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[1][2].headers.Authorization).toBe('Bearer novo');
  });

  it('ordena da consulta mais recente para a mais antiga', async () => {
    const c = (
      IDCONSULTA: number,
      DATACONSULTA: string,
      HORACONSULTA?: string,
    ) => ({
      CODCOLIGADA: 1,
      CODCONSULTAPRONT: 1,
      CODPESSOA: 1784,
      IDCONSULTA,
      DATACONSULTA,
      HORACONSULTA,
    });
    post.mockResolvedValue({
      data: {
        ReadViewResponse: {
          ReadViewResult: [
            c(1762, '2014-09-19T00:00:00'),
            c(143472, '2026-12-17T11:42:00'),
            c(23634, '2019-10-29T00:00:00', '11:00'),
            c(143471, '2026-12-16T11:42:00'),
            c(23633, '2019-10-29T00:00:00', '09:00'),
          ],
        },
      },
    });
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    const { consultas } = await svc.consultarConsultasPront(1784);
    expect(consultas.map((x) => x.IDCONSULTA)).toEqual([
      143472, 143471, 23634, 23633, 1762,
    ]);
  });

  it('informa o último (maior) CODCONSULTAPRONT', async () => {
    post.mockResolvedValueOnce({
      data: {
        ReadViewResponse: {
          ReadViewResult: [
            { ...row, CODCONSULTAPRONT: 2, IDCONSULTA: 10 },
            { ...row, CODCONSULTAPRONT: 4, IDCONSULTA: 11 },
            { ...row, CODCONSULTAPRONT: 3, IDCONSULTA: 12 },
          ],
        },
      },
    });
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    await expect(svc.consultarConsultasPront(1784)).resolves.toMatchObject({
      total: 3,
      ultimo_codconsultapront: 4,
    });

    post.mockResolvedValueOnce({
      data: { ReadViewResponse: { ReadViewResult: null } },
    });
    await expect(svc.consultarConsultasPront(1784)).resolves.toMatchObject({
      total: 0,
      ultimo_codconsultapront: null,
    });
  });

  it('erro da API vira BadGateway', async () => {
    post.mockRejectedValue({ response: { status: 500 }, message: 'boom' });
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    await expect(svc.consultarConsultasPront(1784)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('rejeita codpessoa inválido sem chamar a API', async () => {
    const svc = new SensediaRmFolhaService(
      makeAuth() as unknown as SensediaAuthService,
    );
    for (const v of [0, -1, 1.5, Number.NaN]) {
      await expect(svc.consultarConsultasPront(v)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    expect(post).not.toHaveBeenCalled();
  });
});
