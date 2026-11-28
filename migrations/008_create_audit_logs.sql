-- migrate:up

-- Trilha de auditoria: registra "quem fez o quê e quando". Só recebe INSERT (sem updated_at).
CREATE TABLE audit_logs (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  actor_id        uuid REFERENCES users(id)         ON DELETE SET NULL,
  action          varchar(80) NOT NULL,              -- ex.: 'task.created', 'member.role_changed'
  entity_type     varchar(50) NOT NULL,              -- ex.: 'task', 'project'
  entity_id       uuid,
  metadata        jsonb       NOT NULL DEFAULT '{}'::jsonb, -- dados extras (valor antigo/novo, etc.)
  ip_address      inet,
  request_id      varchar(64),                       -- liga o log à requisição (X-Request-Id)
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_org_created_idx ON audit_logs (organization_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx      ON audit_logs (entity_type, entity_id);
CREATE INDEX audit_logs_actor_idx       ON audit_logs (actor_id);

-- migrate:down
DROP TABLE IF EXISTS audit_logs;