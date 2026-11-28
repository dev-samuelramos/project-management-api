-- migrate:up

CREATE TABLE organizations (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  name       varchar(120) NOT NULL,
  slug       varchar(80)  NOT NULL UNIQUE,   -- identificador amigável (ex.: "minha-empresa")
  owner_id   uuid         NOT NULL REFERENCES users(id) ON DELETE RESTRICT, -- não apaga usuário dono
  created_at timestamptz  NOT NULL DEFAULT now(),
  updated_at timestamptz  NOT NULL DEFAULT now(),

  -- Só minúsculas, números e hífens, sem hífen no início/fim
  CONSTRAINT organizations_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE INDEX organizations_owner_id_idx ON organizations (owner_id);

CREATE TRIGGER organizations_set_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- migrate:down
DROP TABLE IF EXISTS organizations;