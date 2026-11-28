import jwt from 'jsonwebtoken';
import { IRefreshTokenPayload, ITokenPayload } from '../../../shared/interfaces';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../../shared/utils';



// Refresh token recém-criado: o token puro (vai ao cliente), o hash (vai ao banco)
// e a data de expiração (também vai ao banco).
export type IssuedRefreshToken = {
    token: string;
    hash: string;
    expiresAt: Date;
};


// Encapsula o JWT para o AuthService não depender direto da biblioteca.
export class TokenProvider {
  signAccessToken(payload: ITokenPayload): string {
    return signAccessToken(payload);
  }

  signRefreshToken(payload: IRefreshTokenPayload): IssuedRefreshToken {
    const token = signRefreshToken(payload);

    // Lê o "exp" que o próprio JWT gravou (em segundos) e converte para Date
    const { exp } = jwt.decode(token) as { exp: number };

    return { token, hash: hashToken(token), expiresAt: new Date(exp * 1000) };
  }

  verifyAccessToken(token: string): ITokenPayload {
    return verifyAccessToken(token);
  }

  verifyRefreshToken(token: string): IRefreshTokenPayload {
    return verifyRefreshToken(token);
  }

  hash(token: string): string {
    return hashToken(token);
  }
}