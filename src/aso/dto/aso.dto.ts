import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const CODE_SAFE = /^[A-Za-z0-9._\-\/ ]{1,40}$/;
const USUARIO_SAFE = /^[A-Za-z0-9._-]{1,50}$/;

export class ConsultaDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  data!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2359)
  horaconsulta?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  dataaso?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[0-9A-Za-z]{0,20}$/)
  codconsultapront?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  apto?: number;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  @Matches(CODE_SAFE)
  codtipoconsulta!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  @Matches(/^[A-Za-z0-9]{0,10}$/)
  codtipoconsultaesocial?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99)
  tipo?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  codmedico?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  nomemedico?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  regconselho?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  @Matches(CODE_SAFE)
  codentidade!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  codsecaodest?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  codfuncaodest?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  codpostodest?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  codlocaltrabdest?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  datamud?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;
}

export class ExameDto {
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  @Matches(CODE_SAFE)
  codexame!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  data?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(CODE_SAFE)
  codentidade?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  @Matches(/^[A-Za-z0-9]{0,10}$/)
  tipoexame?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1)
  resultnormal?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1)
  apto?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1)
  ativoocupacional?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9.]{0,20}$/)
  cid?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(CODE_SAFE)
  codprocedimento?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1)
  examereferencial?: number;

  @IsOptional()
  @IsInt()
  tipoanormalidade?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  descanormal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  codlaudoexame?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacao?: string;
}

export class ItemDto {
  @IsInt()
  @Min(1)
  codpessoa!: number;

  /** Chapa (matrícula) do PFUNC — preenche Funcionário / eSocial na consulta */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(16)
  @Matches(/^[A-Za-z0-9._-]{1,16}$/)
  chapa?: string;

  @ValidateNested()
  @Type(() => ConsultaDto)
  consulta!: ConsultaDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ExameDto)
  exames!: ExameDto[];
}

export class LoteRequest {
  @IsOptional()
  @IsInt()
  @Min(1)
  coligada?: number;

  @IsOptional()
  @IsString()
  @Matches(USUARIO_SAFE)
  usuario?: string;

  @IsOptional()
  @IsBoolean()
  dry_run?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  itens!: ItemDto[];
}

export interface ConsultaCriada {
  codcoligada: number;
  codpessoa: number;
  idconsulta: string;
  codconsultapront?: string;
  raw_pk: string;
}

export interface ExameCriado {
  codcoligada: number;
  codpessoa: number;
  idconsulta: string;
  codexame: string;
  dataexame: string;
  raw_pk: string;
}

export interface LoteResult {
  status: string;
  step?: string;
  message?: string;
  rm_message?: string;
  consultas_criadas: boolean;
  exames_criados: boolean;
  consultas?: ConsultaCriada[];
  exames?: ExameCriado[];
  warning?: string;
  error?: string;
  dry_run?: boolean;
  backend?: 'soap' | 'sensedia';
  xml_consulta?: string;
  xml_exames?: string;
  json_consulta?: Record<string, string | number>[];
  json_exames?: Record<string, string | number>[];
}
