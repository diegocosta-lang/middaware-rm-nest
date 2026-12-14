import { Request } from 'express';

/** Extrai API key só de headers (X-API-Key ou Authorization Bearer). Sem query. */
export function extractApiKey(req: Request): string {
  const header = req.header('x-api-key');
  if (header) return header.trim();

  const auth = req.header('authorization') || '';
  const parts = auth.split(' ');
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1].trim();
  }
  return '';
}
