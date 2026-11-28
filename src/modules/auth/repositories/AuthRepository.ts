import { query, queryOne, Queryable } from '../../../shared/database/query';

export type RefreshTokenRecord = {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

export type NewRefreshToken = {
  id: string; // gerado pela aplicação, pois precisa ir dentro do JWT (jti)
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
};

export class AuthRepository {
  async createRefreshToken(data: NewRefreshToken, executor?: Queryable): Promise<void> {
    await query(
      `INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [data.id, data.userId, data.familyId, data.tokenHash, data.expiresAt],
      executor,
    );
  }

  findRefreshTokenByHash(tokenHash: string, executor?: Queryable): Promise<RefreshTokenRecord | null> {
    return queryOne<RefreshTokenRecord>(
      `SELECT id,
              user_id    AS "userId",
              family_id  AS "familyId",
              token_hash AS "tokenHash",
              expires_at AS "expiresAt",
              revoked_at AS "revokedAt"
         FROM refresh_tokens
        WHERE token_hash = $1`,
      [tokenHash],
      executor,
    );
  }

  // Revoga UM token e aponta para o que o substituiu.
  // "AND revoked_at IS NULL" garante que só o primeiro a usar o token consegue revogá-lo
  // (se duas requisições chegarem juntas, só uma devolve true).
  async revokeToken(id: string, replacedById: string, executor?: Queryable): Promise<boolean> {
    const result = await query(
      `UPDATE refresh_tokens
          SET revoked_at = now(), replaced_by_id = $2
        WHERE id = $1 AND revoked_at IS NULL`,
      [id, replacedById],
      executor,
    );
    return (result.rowCount ?? 0) > 0;
  }

  // Revoga a cadeia inteira de um login (usado ao detectar reuso ou no logout)
  async revokeFamily(familyId: string, executor?: Queryable): Promise<void> {
    await query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
      [familyId],
      executor,
    );
  }

  // Revoga todos os tokens do usuário (logout em todos os dispositivos)
  async revokeAllForUser(userId: string, executor?: Queryable): Promise<void> {
    await query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [userId],
      executor,
    );
  }
}