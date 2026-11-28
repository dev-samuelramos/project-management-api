import { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { ErrorCodes } from '../errors/ErrorCodes';
import { verifyAccessToken } from '../utils/generateToken';


// Protege rotas: exige o header "Authorization: Bearer <access_token>".
// Se for válido, preenche req.user com { sub, email }.
export const  authenticate: RequestHandler = (req, _res, next) => {
    const header = req.header('authorization');

    if (!header) {
        return next(AppError.unauthorized('Token não informado', ErrorCodes.TOKEN_MISSING));
    }

    const [scheme, token] = header.split(' ');

    if (scheme?.toLowerCase() !== 'bearer' || !token) {
        return next(AppError.unauthorized('Formato inválido. Use: Bearer <token>', ErrorCodes.TOKEN_INVALID));
    }

    try {
        req.user = verifyAccessToken(token);   // lança AppError se inválido ou expirado
        next();
    } catch (error) {
        next(error);
    }
};