-- migrate:up

-- Guarda os refresh tokens para permitir rotação e revogação.
-- A cada renovação o token antigo é revogado e um novo é criado (mesma "família").
CREATE TABLE refresh_tokens (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),  -- a aplicação gera o id antes e o coloca no JWT (jti)
  user_id        uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id      uuid        NOT NULL,               -- agrupa a cadeia de tokens de um mesmo login
  token_hash     char(64)    NOT NULL UNIQUE,        -- SHA-256 em hexadecimal (nunca o token puro)
  expires_at     timestamptz NOT NULL,
  revoked_at     timestamptz,                        -- preenchido quando o token é usado/revogado
  replaced_by_id uuid REFERENCES refresh_tokens(id) ON DELETE SET NULL, -- próximo token da cadeia
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX refresh_tokens_user_id_idx    ON refresh_tokens (user_id);
-- Usado para revogar a família inteira se um token já revogado for reutilizado (sinal de roubo)
CREATE INDEX refresh_tokens_family_id_idx  ON refresh_tokens (family_id);
-- Usado em rotinas de limpeza de tokens vencidos
CREATE INDEX refresh_tokens_expires_at_idx ON refresh_tokens (expires_at);

-- migrate:down
DROP TABLE IF EXISTS refresh_tokens;