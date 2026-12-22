import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Registro do DataServer SmtConsultasProntData (campos com os nomes do RM). */
export class ConsultaPront {
  @ApiProperty({ example: 1 })
  CODCOLIGADA!: number;

  @ApiProperty({ example: 4 })
  CODCONSULTAPRONT!: number;

  @ApiProperty({ example: 129651 })
  IDCONSULTA!: number;

  @ApiProperty({ example: 1784 })
  CODPESSOA!: number;

  @ApiPropertyOptional({ example: '70000004571' })
  CHAPA?: string;

  @ApiPropertyOptional({ example: 70525700 })
  CODMEDICO?: number;

  @ApiPropertyOptional({ example: '2026-01-22T00:00:00' })
  DATACONSULTA?: string;

  @ApiPropertyOptional({ example: '11:00' })
  HORACONSULTA?: string;

  @ApiPropertyOptional({ example: 1, description: '1 = apto' })
  APTO?: number;

  @ApiPropertyOptional({ example: 'ALYA CONSTRUTORA SA' })
  CODENTIDADE?: string;

  @ApiPropertyOptional({ example: 'NOME DA PESSOA' })
  NOME?: string;

  @ApiPropertyOptional({ example: 'ASO - Periodico' })
  CODTIPOCONSULTA?: string;

  @ApiPropertyOptional({ example: 1 })
  TIPO?: number;

  @ApiPropertyOptional({ example: 'Periódico' })
  CODTIPOCONSULTAESOCIAL?: string;
}

/** Retorno do endpoint de consultas do prontuário. */
export class ConsultasProntResponse {
  @ApiProperty({ example: 1784 })
  codpessoa!: number;

  @ApiProperty({
    example: 21,
    description: 'Quantidade de consultas retornadas',
  })
  total!: number;

  @ApiProperty({
    example: 4,
    nullable: true,
    type: Number,
    description:
      'Maior CODCONSULTAPRONT da pessoa (null se não houver consultas)',
  })
  ultimo_codconsultapront!: number | null;

  @ApiProperty({
    type: [ConsultaPront],
    description: 'Consultas ordenadas da mais recente para a mais antiga',
  })
  consultas!: ConsultaPront[];
}
