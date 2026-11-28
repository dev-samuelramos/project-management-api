import { ErrorRequestHandler } from 'express';
import { env } from '../../config/env';
import { AppError, ErrorDetail } from './AppError';
import { ErrorCodes } from './ErrorCodes';



// Converte QUALQUER erro (nosso ou de bibliotecas) em um AppError padronizado
function normalizeError(err: unknown): AppError {
    // 1) Erro que nós mesmos lançamos
    if (err instanceof AppError) return err;

    if(typeof err ===  'object' && err !== null) {
        const e = err as {type?: string; code?: string};

        // 2) Erros do body-parser do Express (JSON malformado / corpo grande demais)
        if (e.type === 'entity.parse.failed') {
            return AppError.badRequest('JSON inválido no corpo da requisição', ErrorCodes.INVALID_JSON);
        }
        if (e.type === 'entity.too.large') {
            return new AppError('Corpo da requisição muito grande', 413, ErrorCodes.PAYLOAD_TOO_LARGE);
        }

        // 3) Erros do PostgreSQL, identificados pelo código SQLSTATE
        switch (e.code) {
            case '23505': // unique_violation
             return AppError.conflict('Já existe um registro com estes dados');
            case '23503': // foreign_key_violation
             return AppError.conflict('A operação viola um vínculo com outro registro');
            case '22P02': // invalid_text_representation (ex.: UUID mal formado)
             return AppError.badRequest('Valor em formato inválido');
        }
    }

    // 4) Qualquer outra coisa é bug nosso: resposta genérica, sem vazar detalhes
    return AppError.internal();
}


// Middleware de erro do Express. Precisa ter exatamente 4 parâmetros.
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  // Se a resposta já começou a ser enviada, delega ao handler padrão do Express
  if (res.headersSent) {
    next(err);
    return;
  }

  const appError = normalizeError(err);
  const isServerError = appError.statusCode >= 500;

  // Só erros 5xx vão para o log (4xx são problema do cliente)
  if (isServerError) {
    console.error(`[${req.requestId}] Erro não tratado:`, err);
  }

  const body: {
    code: string;
    message: string;
    details?: ErrorDetail[];
    requestId: string;
    stack?: string;
  } = {
    code: appError.code,
    message: appError.message,
    requestId: req.requestId, // ajuda a achar a requisição nos logs
  };

  if (appError.details) body.details = appError.details;

  // Stack trace só em desenvolvimento, nunca em produção
  if (isServerError && env.NODE_ENV === 'development' && err instanceof Error) {
    body.stack = err.stack;
  }

  res.status(appError.statusCode).json({ error: body });
};