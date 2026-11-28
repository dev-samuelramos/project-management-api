import { CorsOptions } from 'cors';
import { AppError } from '../shared/errors/AppError';
import { env } from './env';

// Só aceita requisições das origens listadas em CORS_ORIGINS
export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Sem header Origin (Postman, curl, testes, chamadas servidor-servidor) → permite
    if (!origin || env.CORS_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    // AppError (e não Error comum) para o errorHandler responder 403 em vez de 500
    return callback(AppError.forbidden('Origem não permitida pelo CORS'));
  },
  credentials: true, // permite envio de cookies/headers de autenticação
};