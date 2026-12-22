import { AsyncLocalStorage } from 'node:async_hooks';
import { BadRequestException } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

type Empresa = 'egtc' | 'alya';
const contexto = new AsyncLocalStorage<Empresa>();

export function empresaAtual(): Empresa {
  const empresa = contexto.getStore();
  if (!empresa) throw new BadRequestException('empresa é obrigatória');
  return empresa;
}

export function comEmpresa<T>(valor: unknown, executar: () => T): T {
  const empresa = typeof valor === 'string' && valor.trim().toLowerCase();
  if (empresa !== 'alya' && empresa !== 'egtc') {
    throw new BadRequestException(
      'empresa é obrigatória. Informe egtc ou alya.',
    );
  }
  return contexto.run(empresa, executar);
}

export const ApiEmpresa = () =>
  ApiQuery({
    name: 'empresa',
    required: true,
    enum: ['egtc', 'alya'],
    description: 'Selecione a empresa de destino no Sensedia.',
  });
