import { closeDatabase, pool } from '../src/config/database';
import { loadMigrations } from './migrationFiles';


// Desfaz as últimas N migrations (padrão: 1).
// Uso: npm run rollback              → desfaz a última
//      npm run rollback -- --steps=3 → desfaz as 3 últimas
function getSteps(): number {
    const arg = process.argv.find((value) => value.startsWith('--steps='));
    const steps = arg ? Number(arg.split('=')[1]) : 1;

    if (!Number.isInteger(steps) || steps < 1) {
        throw new Error('Use --steps=<número inteiro maior que 0>');
    }
    return steps;
}

async function rollback(): Promise<void> {
    const steps = getSteps();
    const client = await pool.connect();

    try {
        // Pega as últimas aplicadas, da mais recente para a mais antiga
        const { rows } = await client.query<{ name: string }>(
      'SELECT name FROM schema_migrations ORDER BY name DESC LIMIT $1',
      [steps],
    );

    if (rows.length === 0) {
        console.log('Nada para desfazer.');
        return;
    }

    const byName = new Map((await loadMigrations()).map((migration) => [migration.name, migration]));

    for (const { name } of rows) {
        const migration = byName.get(name);
        if (!migration) throw new Error(`Arquivo ${name} não encontrado em /migrations`);

        try {
            await client.query('BEGIN');
            await client.query(migration.down);
            await client.query('DELETE FROM schema_migrations WHERE name = $1', [name]);
            await client.query('COMMIT');
            console.log(`↩ Desfeita: ${name}`);
        } catch (error) {
            await client.query('ROLLBACK');
            throw new Error(`Falha ao desfazer ${name}: ${(error as Error).message}`);
        }
    }
    } finally {
        client.release();
    }
}


async function main(): Promise<void> {
    try {
        await rollback();
    } catch (error) {
        console.error('x', (error as Error).message);
        process.exitCode = 1;
    } finally {
        await closeDatabase();
    }
}

void main();