import { PoolClient, Result } from 'pg';
import { pool } from '../../config/database';


// Executa várias operações como uma unidade ACID: ou tudo é gravado, ou nada.
//
// Exemplo:
//   await withTransaction(async (client) => {
//     const org = await orgRepo.create(data, client);
//     await membershipRepo.create({ organizationId: org.id, ... }, client);
//   });

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();   // pega UMA conexão exclusiva do pool


    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');   // desfaz tudo se qualquer passo falhar
        throw error;                      // propaga o erro original
    } finally {
        client.release();                 // SEMPRE devolve a conexão, senão o pool esgota
    }
}