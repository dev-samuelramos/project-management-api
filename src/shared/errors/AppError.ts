import { ErrorCode, ErrorCodes } from './ErrorCodes';


// Detalhe de um erro de validação (ex.: qual campo falhou e por quê)
export interface ErrorDetail {
    field?: string;
    message: string;
}

// Erro "esperado" da aplicação. Services lançam AppError e o errorHandler
// transforma em resposta HTTP, sem precisar de try/catch em cada controller.
export class AppError extends Error {
    public readonly statusCode: number;
    public readonly code: ErrorCode;
    public readonly details?: ErrorDetail[];

    constructor(
        message: string,
        statusCode: number = 500,
        code: ErrorCode = ErrorCodes.INTERNAL_ERROR,
        details?: ErrorDetail[],
    ) {
        super(message);
        this.name = 'AppError';
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        Error.captureStackTrace(this,this.constructor);  // stack trace limpo
    }


     // ---------- Fábricas: deixam o código dos services mais legível ----------
    // Uso: throw AppError.notFound('Projeto não encontrado');

    static  badRequest(
        message = 'Requisição inválida',
        code: ErrorCode = ErrorCodes.VALIDATION_ERROR,
        details?: ErrorDetail[],
    ): AppError {
        return new AppError(message, 400, code, details);
    }

    static unauthorized(message = 'Não autenticado', code: ErrorCode = ErrorCodes.UNAUTHORIZED): AppError {
        return new AppError(message, 401,code);
    }

    static forbidden(message = 'Você não tem permissão para esta ação'): AppError {
        return new AppError(message, 403, ErrorCodes.FORBIDDEN);
    }

    static  notFound(message = 'Recurso não encontrado', code: ErrorCode = ErrorCodes.NOT_FOUND): AppError {
        return new AppError(message, 404, code);
    }

    static conflict(message = 'Conflito com o estado atual do recurso', code: ErrorCode = ErrorCodes.CONFLICT): AppError {
        return new AppError(message, 409, code);
    }

    static tooManyRequests(message = 'Muitas requisições. Tente novamente mais tarde'): AppError {
        return new AppError(message, 429, ErrorCodes.RATE_LIMIT_EXCEEDED);
    }

    static internal(message = 'Erro interno do servidor'): AppError {
        return new AppError(message, 500, ErrorCodes.INTERNAL_ERROR);
    }
}