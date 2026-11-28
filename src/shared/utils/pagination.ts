import { z } from 'zod';


// Schema Zod para validar ?page=1&limit=20 na query string.
// z.coerce converte a string da URL para número automaticamente.
export const  paginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),  // teto de 100 por página
});


export interface PaginationParams {
    page: number;
    limit: number;
    offset: number; // quantos registros pular no SQL (OFFSET)
}


export interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
}


export interface  PaginatedResponse<T> {
    data: T[];
    meta: PaginationMeta;
}


// Calcula limit/offset com valores sempre seguros
export function getPagination(page = 1, limit = 20): PaginationParams {
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
    return {page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit};
}


// Monta o formato padrão de resposta de listagens
export function buildPaginatedResponse<T>(
    items: T[],
    total: number,
    { page, limit }: Pick<PaginationParams, 'page' | 'limit'>,
): PaginatedResponse<T> {
    const  totalPages = Math.ceil(total / limit);
    return {
        data: items,
        meta: {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page< totalPages,
            hasPreviousPage: page > 1,
        },
    };
}