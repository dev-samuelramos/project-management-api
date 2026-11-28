import { RequestHandler } from 'express';
import { ZodError, ZodType } from 'zod';
import { AppError, ErrorDetail } from '../errors/AppError';
import { ErrorCodes } from '../errors/ErrorCodes';


interface ValidationSchemas {
    body?: ZodType;
    query?: ZodType;
    params?: ZodType;
}

// Transforma os erros do Zod em uma lista legível: { field: 'body.email', message: '...' }
function toDetails(source: string, error: ZodError): ErrorDetail[] {
    return error.issues.map((issue) => ({
        field: [source, ...issue.path].map(String).join('.'),
        message: issue.message,
    }));
}


// Valida body, query e/ou params com Zod ANTES de chegar no controller.
// Os dados validados (já convertidos e com defaults aplicados) substituem os originais.
//
// Uso na rota:
//   router.post('/', validate({ body: createProjectSchema }), controller.create);
export function validate(schemas: ValidationSchemas): RequestHandler {
    return (req, res, next) => {
        const details: ErrorDetail[] = [];


        if (schemas.body) {
            const result = schemas.body.safeParse(req.body);
            if (result.success) req.body = result.data;
            else details.push(...toDetails('body', result.error));
        }

        if (schemas.params) {
            const result = schemas.params.safeParse(req.params);
            if (result.success) req.params = result.data as typeof req.params;
            else details.push(...toDetails('params', result.error));
        }


        if (schemas.query) {
            const result = schemas.query.safeParse(req.query);
            if (result.success) {
                // No Express 5, req.query é somente leitura: precisamos redefinir a propriedade
                Object.defineProperty(req, 'query', { value: result.data, writable: true, configurable: true });
            } else {
                details.push(...toDetails('query', result.error));
            }
        }

        if (details.length > 0) {
            return next(AppError.badRequest('Dados inválidos', ErrorCodes.VALIDATION_ERROR, details));
        }
        next();
    };
}