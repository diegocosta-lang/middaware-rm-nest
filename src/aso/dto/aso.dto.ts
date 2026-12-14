export interface ConsultaDto {
  data: string;
  horaconsulta?: number;
  dataaso?: string;
  codconsultapront?: string;
  apto?: number;
  codtipoconsulta: string;
  codtipoconsultaesocial?: string;
  tipo?: number;
  codmedico?: number;
  nomemedico?: string;
  regconselho?: string;
  codentidade: string;
  codsecaodest?: string;
  codfuncaodest?: string;
  codpostodest?: string;
  codlocaltrabdest?: string;
  datamud?: string;
  observacao?: string;
}

export interface ExameDto {
  codexame: string;
  data?: string;
  codentidade?: string;
  tipoexame?: string;
  resultnormal?: number;
  apto?: number;
  ativoocupacional?: number;
  cid?: string;
  codprocedimento?: string;
  examereferencial?: number;
  tipoanormalidade?: number;
  descanormal?: string;
  codlaudoexame?: string;
  observacao?: string;
}

export interface ItemDto {
  codpessoa: number;
  consulta: ConsultaDto;
  exames: ExameDto[];
}

export interface LoteRequest {
  coligada?: number;
  usuario?: string;
  dry_run?: boolean;
  itens: ItemDto[];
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
  xml_consulta?: string;
  xml_exames?: string;
}
