import { createHash } from 'node:crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { jwtConfig } from '../../config/jwt';
import { AppError } from '../errors/AppError';
import { ErrorCodes } from '../errors/ErrorCodes';
import { IRefreshTokenPayload, ITokenPayload } from '../interfaces/ITokenPayload';


// ---------- Geração ----------
export function signAccessToken(payload: ITokenPayload): string {
    return jwt.sign(payload, jwtConfig.access.secret, {
        algorithm:  'HS256',
         // O valor vem do .env como string ("15m"); o cast satisfaz o tipo do jsonwebtoken
         expiresIn: jwtConfig.access.expiresIn as SignOptions['expiresIn'],
    });
}

export function signRefreshToken(payload: IRefreshTokenPayload): string {
    return jwt.sign(payload,jwtConfig.refresh.secret, {
        algorithm: 'HS256',
        expiresIn: jwtConfig.refresh.expiresIn as SignOptions['expiresIn'],
    });
}


// ---------- Verificação ----------
// Verifica assinatura e expiração. Converte os erros do jsonwebtoken em AppError.
function verifyToken(token: string, secret: string): jwt.JwtPayload {
  try {
    // "algorithms" fixo impede o ataque de trocar o algoritmo do token
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof decoded === 'string') throw new Error('Payload inválido');
    return decoded;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw AppError.unauthorized('Token expirado', ErrorCodes.TOKEN_EXPIRED);
    }
    throw AppError.unauthorized('Token inválido', ErrorCodes.TOKEN_INVALID);
  }
}

export function verifyAccessToken(token: string): ITokenPayload {
  const decoded = verifyToken(token, jwtConfig.access.secret);

  // Garante que o payload tem o formato que esperamos
  if (typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
    throw AppError.unauthorized('Token inválido', ErrorCodes.TOKEN_INVALID);
  }
  return { sub: decoded.sub, email: decoded.email };
}

export function verifyRefreshToken(token: string): IRefreshTokenPayload {
  const decoded = verifyToken(token, jwtConfig.refresh.secret);

  if (
    typeof decoded.sub !== 'string' ||
    typeof decoded.jti !== 'string' ||
    typeof decoded.family !== 'string'
  ) {
    throw AppError.unauthorized('Token inválido', ErrorCodes.TOKEN_INVALID);
  }
  return { sub: decoded.sub, jti: decoded.jti, family: decoded.family };
}

// ---------- Armazenamento seguro ----------

// O refresh token NUNCA é salvo puro no banco, só o hash SHA-256 (64 caracteres hex).
// Se o banco vazar, os tokens salvos não servem para nada.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}