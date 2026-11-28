import rateLimit from 'express-rate-limit';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';


function  buildLimiter(windowMs: number, limit: number) {
    return rateLimit({
        windowMs,                  // janela de tempo em ms
        limit,                     // máximo de requisições por IP dentro da janela
        standardHeaders: 'draft-7', // envia RateLimit-* nos headers da resposta
        legacyHeaders: false,      // desliga os antigos X-RateLimit-*
        skip: () => env.NODE_ENV === 'test', // não atrapalha os testes
        // Em vez de responder direto, delega ao nosso errorHandler (formato padronizado)
        handler: (_req, _res, next) => next(AppError.tooManyRequests()),
    });
}


// Limite geral da API (configurável pelo .env)
export const apiRateLimiter = buildLimiter(env.RATE_LIMIT_WINDOW_MS, env.RATE_LIMIT_MAX);

// Limite BEM mais rígido para login/registro: dificulta força bruta (10 tentativas / 15 min)
export const authRateLimiter = buildLimiter(15 * 60 * 1000, 10);