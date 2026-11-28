import { Queryable } from '../database/query';
import { PaginationParams } from '../utils/pagination';

// Resultado de uma listagem paginada na camada de repositório
export interface PagedResult<T> {
    items: T[];
    total: number;   // total de registros (ignorando a paginação)
}


// Contrato base que os repositórios podem seguir.
// TEntity = o que sai do banco | TCreate = dados para criar | TUpdate = dados para atualizar
// O parâmetro "executor" permite rodar a query dentro de uma transação (PoolClient)
// ou direto no pool (padrão).
export interface IRepository<TEntity, TCreate, TUpdate = Partial<TCreate>> {
    findById(id: string, executor?: Queryable): Promise<TEntity | null>;
    findAll(pagination: PaginationParams, executor?: Queryable): Promise<PagedResult<TEntity>>;
    create(data: TCreate, executor?: Queryable): Promise<TEntity>;
    update(id: string, data: TUpdate, executor?: Queryable): Promise<TEntity | null>;
    delete(id: string, executor?: Queryable): Promise<boolean>; // true se removeu algo
}