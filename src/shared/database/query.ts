import { QueryResult, QueryResultRow } from 'pg';
import { pool } from '../../config/database';


// Qualquer coisa que execute queries: o Pool inteiro OU um client de transação.
// Os repositórios recebem um Queryable e não precisam saber qual dos dois é.
export interface Queryable {
    query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

// Executa uma query e devolve o resultado completo (rows, rowCount...)
// SEMPRE use parâmetros ($1, $2...) e nunca concatene strings: evita SQL Injection.
export function query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = [],
    executor: Queryable = pool,
): Promise<QueryResult<T>> {
    return executor.query<T>(text, params);
}


// Atalho: devolve só a primeira linha, ou null se não houver nenhuma
export async function queryOne<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = [],
    executor: Queryable = pool,
): Promise<T | null> {
    const result = await executor.query<T>(text, params);
    return result.rows[0] ?? null;
}