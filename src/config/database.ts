import {Pool} from 'pg';
import {env} from './env';


// Pool mantém várias conexões abertas e reaproveita entre as requisições
export const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 10,         // máximo de conexões simultâneas
    idleTimeoutMillis: 30_000,      // fecha conexões ociosas após 30s
    connectionTimeoutMillis: 5_000  // falha se não conectar em 5s
});


// Evita que o processo caia se uma conexão ociosa der erro
pool.on('error', (error) => {
    console.error('Erro inesperado no pool do PostgreSQL:', error);
});


// Usado no startup para garantir que o banco está acessível
export async function checkDatabaseConnection(): Promise<void> {
    const client = await pool.connect();
    try {
        await client.query('SELECT 1');
    } finally {
        client.release();  // sempre devolve a conexão ao pool
    }
}

// Usado no shutdown e nos testes para fechar todas as conexões
export async function closeDatabase(): Promise<void> {
    await pool.end();
}