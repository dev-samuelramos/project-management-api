import { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { ErrorCodes } from '../errors/ErrorCodes';


// Vai DEPOIS de todas as rotas: se chegou aqui, nenhuma rota casou com a requisição
export const notFound: RequestHandler = (req, _res, next) => {
    next(AppError.notFound(`Rota ${req.method} ${req.originalUrl} não encontrada`, ErrorCodes.ROUTE_NOT_FOUND));
};