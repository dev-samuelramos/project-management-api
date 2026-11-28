-- migrate:up

CREATE TABLE tasks (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  project_id   uuid         NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title        varchar(200) NOT NULL,
  description  text,
  status       varchar(20)  NOT NULL DEFAULT 'TODO',
  priority     varchar(20)  NOT NULL DEFAULT 'MEDIUM',
  assignee_id  uuid REFERENCES users(id) ON DELETE SET NULL, -- responsável (pode ficar sem)
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date     timestamptz,
  completed_at timestamptz,                                  -- preenchido pelo service ao concluir
  created_at   timestamptz  NOT NULL DEFAULT now(),
  updated_at   timestamptz  NOT NULL DEFAULT now(),

  CONSTRAINT tasks_status_check   CHECK (status   IN ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELED')),
  CONSTRAINT tasks_priority_check CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT'))
);

-- Índices pensados para os filtros mais comuns da listagem
CREATE INDEX tasks_project_status_idx ON tasks (project_id, status);
CREATE INDEX tasks_project_due_idx    ON tasks (project_id, due_date);
CREATE INDEX tasks_assignee_idx       ON tasks (assignee_id);

-- Busca por texto (título + descrição) usando o dicionário de português
CREATE INDEX tasks_search_idx ON tasks
  USING GIN (to_tsvector('portuguese', title || ' ' || coalesce(description, '')));

CREATE TRIGGER tasks_set_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- migrate:down
DROP TABLE IF EXISTS tasks;