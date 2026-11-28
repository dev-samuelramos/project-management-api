import { closeDatabase, pool } from '../src/config/database';
import { loadMigrations } from './migrationFiles';


// Aplica, em ordem, todas as migrations que ainda não rodaram.
async function migrate(): Promise<void> {
    const client = await pool.connect();

    try {
         // Tabela de controle: guarda quais migrations já foram aplicadas
        await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       varchar(255) PRIMARY KEY,
        applied_at timestamptz  NOT NULL DEFAULT now()
      )
    `);

    const  { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.name));


    const pending = (await loadMigrations()).filter((migration) => !applied.has(migration.name));

    if (pending.length === 0) {
        console.log('Nenhuma migration pendente.');
        return;
    }

    for (const migration of pending) {
        try {
             // Cada migration roda em uma transação: se falhar, nada é aplicado
             await client.query('BEGIN');
             await client.query(migration.up);
             await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [migration.name]);
             await client.query('COMMIT');
             console.log(`Aplicada: ${migration.name}`);
        } catch (error) {
            await client.query('ROLLBACK');
            throw new Error(`Falha em ${migration.name}: ${(error as Error).message}`);
        }
    }

    console.log(`${pending.length} migration(s) aplicada(s).`);
    } finally {
        client.release();
    }
}


async function  main(): Promise<void> {
    try {
        await migrate();
    } catch (error) {
      console.error('', (error as Error).message);
      process.exitCode = 1;  // sinaliza falha para CI/terminal
    } finally {
        await closeDatabase();  // sem isso o processo ficaria preso com o pool aberto
    }
}


void main();