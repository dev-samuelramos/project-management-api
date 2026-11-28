-- migrate:up

-- Liga usuários a organizações com um papel (quem pode fazer o quê)
CREATE TABLE memberships (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         uuid        NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
  role            varchar(20) NOT NULL DEFAULT 'MEMBER',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT memberships_role_check CHECK (role IN ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER')),
  -- Um usuário só pode ter UM vínculo por organização
  CONSTRAINT memberships_org_user_key UNIQUE (organization_id, user_id)
);

-- "Em quais organizações este usuário está?"
CREATE INDEX memberships_user_id_idx ON memberships (user_id);

CREATE TRIGGER memberships_set_updated_at
  BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- migrate:down
DROP TABLE IF EXISTS memberships;