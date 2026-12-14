import { cleanRmMessage, describeRmError } from './rm-error';

describe('rm-error', () => {
  it('remove pilha .NET', () => {
    const raw =
      'Violação de chave estrangeira\r\n\r\nPossíveis causas:\r\n  - inclusão de registro detalhe sem um registro mestre associado\r\n   em RM.Lib.Data.DbServices.QueryUpdateJoin(DataTable table)\r\n=======================================\r\n   em RM.Lib.Server.RMSDataServer.SaveRecord()';
    const got = cleanRmMessage(raw);
    expect(got).toContain('Violação de chave estrangeira');
    expect(got).not.toContain('RM.Lib');
    expect(got).not.toContain('====');
  });

  it('describeRmError adiciona hint de FK em exames', () => {
    const { message, rmMessage } = describeRmError(
      'exames',
      'Violação de chave estrangeira\n   em RM.Lib.Data.DbServices.X()',
    );
    expect(message).toContain('exame(s)');
    expect(message).toContain('cid');
    expect(rmMessage).not.toContain('RM.Lib');
  });
});
