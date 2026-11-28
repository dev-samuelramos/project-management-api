-- migrate:up

CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  task_id    uuid        NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id  uuid REFERENCES users(id) ON DELETE SET NULL, -- o comentário permanece se o autor for removido
  content    text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  -- Não aceita comentário vazio ou só com espaços
  CONSTRAINT comments_content_check CHECK (length(trim(content)) > 0)
);

-- Lista os comentários de uma tarefa em ordem cronológica
CREATE INDEX comments_task_created_idx ON comments (task_id, created_at);

CREATE TRIGGER comments_set_updated_at
  BEFORE UPDATE ON comments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- migrate:down
DROP TABLE IF EXISTS comments;