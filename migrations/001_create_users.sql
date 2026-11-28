-- migrate:up

-- Função reutilizável: atualiza "updated_at" automaticamente a cada UPDATE.
-- Todas as tabelas com updated_at usam esta mesma função.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  name          varchar(120) NOT NULL,
  email         varchar(255) NOT NULL,
  password_hash varchar(255) NOT NULL,           -- hash bcrypt, nunca a senha pura
  is_active     boolean      NOT NULL DEFAULT true,
  created_at    timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz  NOT NULL DEFAULT now()
);

-- E-mail único sem diferenciar maiúsculas/minúsculas (Ana@x.com = ana@x.com)
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- migrate:down
DROP TABLE IF EXISTS users;
DROP FUNCTION IF EXISTS set_updated_at();