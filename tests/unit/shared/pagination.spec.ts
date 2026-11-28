import {
  buildPaginatedResponse,
  getPagination,
  paginationQuerySchema,
} from '../../../src/shared/utils/pagination';


describe('pagination', () => {
    it('calcula o offset corretamente', () => {
        expect(getPagination(3, 10)).toEqual({ page: 3, limit: 10, offset: 20 });
    });

    it('limita valores fora do intervalo seguro', () => {
        expect(getPagination(0, 9999)).toEqual({ page: 1, limit: 100, offset: 0 });
    });

    it('monta o meta da resposta', () => {
        const result = buildPaginatedResponse(['a', 'b'], 25, { page: 2, limit: 10 });


        expect(result.meta.totalPages).toBe(3);
        expect(result.meta.hasNextPage).toBe(true);
        expect(result.meta.hasPreviousPage).toBe(true);
    });

    it('aplica valores padrão e converte strings da query', () => {
        expect(paginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
        expect(paginationQuerySchema.parse({ page: '2', limit: '5' })).toEqual({ page: 2, limit: 5 });
    });
});