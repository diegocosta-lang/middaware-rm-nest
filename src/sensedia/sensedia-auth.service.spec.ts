import { comEmpresa } from './empresa';
import { BadGatewayException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { SensediaAuthService } from './sensedia-auth.service';

jest.mock('axios');
const post = axios.post as jest.Mock;

function makeService(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    'sensedia.baseUrl': 'https://api.example.com/prd',
    'sensedia.clientId': 'id',
    'sensedia.clientSecret': 'secret',
    ...overrides,
  };
  const config = { get: (k: string) => values[k] } as unknown as ConfigService;
  return new SensediaAuthService(config);
}

function tokenResponse(token: string, expiresIn = 86400) {
  return {
    data: { access_token: token, token_type: 'Bearer', expires_in: expiresIn },
  };
}

describe('SensediaAuthService', () => {
  beforeEach(() => {
    post.mockReset();
    jest.useRealTimers();
  });

  it('isola tokens por empresa em chamadas simultâneas', async () => {
    const svc = makeService({
      'sensedia.alya.baseUrl': 'https://alya.example.com/prd',
      'sensedia.alya.clientId': 'alya',
      'sensedia.alya.clientSecret': 'secret2',
    });
    post
      .mockResolvedValueOnce(tokenResponse('egtc'))
      .mockResolvedValueOnce(tokenResponse('alya'));
    const obter = (empresa?: string) =>
      comEmpresa(empresa, async () => {
        await Promise.resolve();
        return svc.getAccessToken();
      });
    expect(
      await Promise.all([obter('egtc'), obter('ALYA'), obter('egtc')]),
    ).toEqual(['egtc', 'alya', 'egtc']);
    expect(await obter('alya')).toBe('alya');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenNthCalledWith(
      2,
      'https://alya.example.com/prd/oauth2/v1/access-token',
      expect.any(String),
      expect.objectContaining({
        auth: { username: 'alya', password: 'secret2' },
      }),
    );
    expect(() => obter('outra')).toThrow('empresa');
  });

  it.each([undefined, '', ' ', ['alya', 'egtc']])(
    'recusa empresa ausente ou inválida %j',
    (valor) => {
      expect(() => comEmpresa(valor, () => true)).toThrow('empresa');
    },
  );

  const testeEgtc = (nome: string, teste: () => Promise<void>) =>
    it(nome, () => comEmpresa('egtc', teste));

  testeEgtc('chama o endpoint com Basic Auth e form url encoded', async () => {
    post.mockResolvedValue(tokenResponse('t1'));
    const svc = makeService();

    await expect(svc.getAccessToken()).resolves.toBe('t1');
    expect(post).toHaveBeenCalledWith(
      'https://api.example.com/prd/oauth2/v1/access-token',
      'grant_type=client_credentials',
      expect.objectContaining({
        auth: { username: 'id', password: 'secret' },
        headers: expect.objectContaining({
          'Content-Type': 'application/x-www-form-urlencoded',
        }),
      }),
    );
  });

  testeEgtc('reaproveita o token em cache', async () => {
    post.mockResolvedValue(tokenResponse('t1'));
    const svc = makeService();

    await svc.getAccessToken();
    await svc.getAccessToken();
    await expect(svc.getAuthorizationHeader()).resolves.toBe('Bearer t1');
    expect(post).toHaveBeenCalledTimes(1);
  });

  testeEgtc('chamadas simultâneas fazem uma única requisição', async () => {
    post.mockResolvedValue(tokenResponse('t1'));
    const svc = makeService();

    const tokens = await Promise.all([
      svc.getAccessToken(),
      svc.getAccessToken(),
      svc.getAccessToken(),
    ]);
    expect(tokens).toEqual(['t1', 't1', 't1']);
    expect(post).toHaveBeenCalledTimes(1);
  });

  testeEgtc('renova o token perto da expiração', async () => {
    jest.useFakeTimers({ now: 0 });
    post
      .mockResolvedValueOnce(tokenResponse('t1', 86400))
      .mockResolvedValueOnce(tokenResponse('t2'));
    const svc = makeService();

    await expect(svc.getAccessToken()).resolves.toBe('t1');
    jest.setSystemTime(86400_000 - 6 * 60_000); // ainda fora da margem de 5 min
    await expect(svc.getAccessToken()).resolves.toBe('t1');
    jest.setSystemTime(86400_000 - 4 * 60_000); // dentro da margem: renova
    await expect(svc.getAccessToken()).resolves.toBe('t2');
    expect(post).toHaveBeenCalledTimes(2);
  });

  testeEgtc('invalidateToken força um novo token', async () => {
    post
      .mockResolvedValueOnce(tokenResponse('t1'))
      .mockResolvedValueOnce(tokenResponse('t2'));
    const svc = makeService();

    await svc.getAccessToken();
    svc.invalidateToken();
    await expect(svc.getAccessToken()).resolves.toBe('t2');
  });

  testeEgtc('falha de rede não fica em cache e lança BadGateway', async () => {
    post
      .mockRejectedValueOnce(new Error('ECONNRESET'))
      .mockResolvedValueOnce(tokenResponse('t1'));
    const svc = makeService();

    await expect(svc.getAccessToken()).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    await expect(svc.getAccessToken()).resolves.toBe('t1');
  });

  testeEgtc('sem configuração lança BadGateway sem chamar a API', async () => {
    const svc = makeService({ 'sensedia.clientSecret': '' });
    await expect(svc.getAccessToken()).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    expect(post).not.toHaveBeenCalled();
  });
});
