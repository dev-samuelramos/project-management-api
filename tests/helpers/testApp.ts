import supertest from 'supertest';
import { createApp } from '../../src/app';

// Prefixo de todas as rotas de negócio
export const API = '/api/v1';

// Cliente HTTP de teste: chama o app Express direto, sem abrir porta fixa.
// Uso: const api = createTestClient();  →  api.get('/api/v1/users/me').set(auth)
export function createTestClient() {
  return supertest(createApp());
}

// Extrai os campos com erro de uma resposta 400 de validação.
// Ex.: ['body.email', 'body.password']
export function fieldsOf(res: { body: { error?: { details?: Array<{ field?: string }> } } }): string[] {
  return (res.body.error?.details ?? []).map((detail) => detail.field ?? '');
}