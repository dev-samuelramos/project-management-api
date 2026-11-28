import { closeDatabase } from '../../src/config/database';
import { env } from '../../src/config/env';
import { query } from '../../src/shared/database/query';

// Todas as tabelas de negócio (schema_migrations fica de fora: é o controle das migrations)
export const TABLES = [
  'audit_logs',
  'comments',
  'tasks',
  'projects',
  'memberships',
  'refresh_tokens',
  'organizations',
  'users',
] as const;

export type TestTable = (typeof TABLES)[number];

// Trava de segurança: o banco precisa ter nome terminando em "_test".
// Sem isso, um .env.test apontando para o banco de desenvolvimento seria APAGADO a cada teste.
export function assertTestDatabase(): void {
  const databaseName = new URL(env.DATABASE_URL).pathname.replace(/^\//, '');

  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Os testes de integração apagam dados e só rodam em bancos terminados em "_test". ` +
        `Banco atual: "${databaseName}". Ajuste o DATABASE_URL do .env.test.`,
    );
  }
}

// Confere se as migrations já foram aplicadas no banco de testes
export async function assertSchemaReady(): Promise<void> {
  const { rows } = await query<{ count: number }>(
    `SELECT count(*)::int AS count
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [[...TABLES]],
  );

  if (rows[0]?.count !== TABLES.length) {
    throw new Error('Banco de testes sem as tabelas. Rode: NODE_ENV=test npm run migrate');
  }
}

// Esvazia todas as tabelas (CASCADE resolve a ordem das chaves estrangeiras)
export async function truncateAll(): Promise<void> {
  await query(`TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
}

// Registra os hooks do Jest para um arquivo de integração. Chame UMA vez no topo do spec:
//   useTestDatabase();
//
// - antes do arquivo: valida que é banco de teste e que as tabelas existem
// - antes de CADA teste: limpa tudo (testes independentes uns dos outros)
// - depois do arquivo: fecha o pool (senão o Jest fica com "handles abertos")
export function useTestDatabase(): void {
  beforeAll(async () => {
    assertTestDatabase();
    await assertSchemaReady();
  });

  beforeEach(async () => {
    await truncateAll();
  });

  afterAll(async () => {
    await closeDatabase();
  });
}

// ---------- Auxiliares para conferir o banco direto nos testes ----------

// Quantos registros existem em uma tabela
export async function countRows(table: TestTable): Promise<number> {
  const { rows } = await query<{ count: string }>(`SELECT count(*) FROM ${table}`);
  return Number(rows[0]?.count ?? 0);
}

export type AuditRow = {
  action: string;
  actorId: string | null;
  entityId: string | null;
  organizationId: string | null;
  metadata: Record<string, unknown>;
};

// Registros de auditoria de uma ação (ex.: 'project.created'), do mais antigo ao mais novo
export async function getAuditLogs(action: string): Promise<AuditRow[]> {
  const { rows } = await query<AuditRow>(
    `SELECT action,
            actor_id        AS "actorId",
            entity_id       AS "entityId",
            organization_id AS "organizationId",
            metadata
       FROM audit_logs
      WHERE action = $1
      ORDER BY created_at, id`,
    [action],
  );
  return rows;
}