import { AppError } from '../../../src/shared/errors/AppError';
import { ErrorCodes } from '../../../src/shared/errors/ErrorCodes';


describe('AppError', () => {
    it('cria um erro 404 com o código padrão', () => {
        const error = AppError.notFound('Projeto não encontrado');


        expect(error).toBeInstanceOf(Error);
        expect(error.statusCode).toBe(404);
        expect(error.code).toBe(ErrorCodes.NOT_FOUND);
        expect(error.message).toBe('Projeto não encontrado');
    });

    it('guarda os detalhes de validação', () => {
        const error = AppError.badRequest('Dados inválidos', ErrorCodes.VALIDATION_ERROR,[
            {field: 'body.email', message: 'E-mail inválido'},
        ]);

        expect(error.statusCode).toBe(400);
        expect(error.details).toHaveLength(1);
    });
});