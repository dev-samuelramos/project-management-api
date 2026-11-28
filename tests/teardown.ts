import dotenv from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { Client } from 'pg';

// Roda UMA vez, ao final de todos os testes, em um processo separado
// (por isso não usa nada do src/: configuração e conexão são próprias).
// Objetivo: deixar o banco de testes vazio depois da execução.

// Mesma lista usada em helpers/testDatabase.ts (processos diferentes, então duplicamos)
const TABLES = [
  'audit_logs',
  'comments',
  'tasks',
  'projects',
  'memberships',
  'refresh_tokens',
  'organizations',
  'users',
];

export default async function globalTeardown(): Promise<void> {
  // Lê o .env.test sem poluir o process.env e sem imprimir logs
  const fromFile = existsSync('.env.test') ? dotenv.parse(readFileSync('.env.test')) : {};
  const databaseUrl = process.env.DATABASE_URL ?? fromFile.DATABASE_URL;
  if (!databaseUrl) return;

  // Trava de segurança: nunca limpa um banco que não seja de teste
  const databaseName = new URL(databaseUrl).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    console.warn(`[teardown] "${databaseName}" não termina com _test; limpeza ignorada.`);
    return;
  }

  const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 2000 });
  let connected = false;

  try {
    await client.connect();
    connected = true;
    await client.query(`TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
  } catch {
    // Banco indisponível ou sem as tabelas (ex.: você rodou só os testes unitários).
    // Não é motivo para falhar a execução.
  } finally {
    if (connected) await client.end();
  }
}