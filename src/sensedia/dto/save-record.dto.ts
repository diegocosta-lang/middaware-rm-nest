import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Chave de um registro gravado (linha do SaveRecordResult separada nos campos da PK). */
export class ChaveGravada {
  @ApiProperty({
    example: '1;1784;143471;0031;16/12/2026 00:00:00',
    description: 'Linha original devolvida pelo RM',
  })
  chave!: string;

  @ApiPropertyOptional({ example: 1 })
  CODCOLIGADA?: number | string;

  @ApiPropertyOptional({ example: 143471 })
  IDCONSULTA?: number | string;

  @ApiPropertyOptional({ example: 1784, description: 'Somente em exames' })
  CODPESSOA?: number | string;

  @ApiPropertyOptional({ example: '0031', description: 'Somente em exames' })
  CODEXAME?: number | string;

  @ApiPropertyOptional({
    example: '16/12/2026 00:00:00',
    description: 'Somente em exames',
  })
  DATAEXAME?: number | string;

  [campo: string]: number | string | undefined;
}

/** Retorno de um SaveRecord (consultas ou exames). */
export class SaveRecordResultado {
  @ApiProperty({ enum: ['ok', 'dry_run'], example: 'ok' })
  status!: 'ok' | 'dry_run';

  @ApiProperty({ example: 'SmtExamesProntPessoaData' })
  dataServerName!: string;

  @ApiProperty({ example: 2 })
  total!: number;

  @ApiPropertyOptional({
    type: [ChaveGravada],
    description: 'Chaves gravadas (status ok)',
  })
  chaves?: ChaveGravada[];

  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description: 'Somente em dry_run: registros que seriam enviados',
  })
  registros?: Record<string, unknown>[];
}
