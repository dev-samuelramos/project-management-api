-- migrate:up

CREATE TABLE projects (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  organization_id uuid         NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name            varchar(150) NOT NULL,
  description     text,
  status          varchar(20)  NOT NULL DEFAULT 'ACTIVE',
  start_date      date,
  due_date        date,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL, -- mantém o projeto se o autor sumir
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now(),

  CONSTRAINT projects_status_check CHECK (status IN ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED')),
  -- O prazo final não pode ser anterior ao início
  CONSTRAINT projects_dates_check CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date),
  -- Nome único dentro da mesma organização
  CONSTRAINT projects_org_name_key UNIQUE (organization_id, name)
);

-- Listagem de projetos da organização filtrando por status
CREATE INDEX projects_org_status_idx ON projects (organization_id, status);

CREATE TRIGGER projects_set_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- migrate:down
DROP TABLE IF EXISTS projects;