import { query, queryOne, Queryable } from '../../../shared/database/query';
import { buildUpdateSet } from '../../../shared/database/buildUpdate';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { Task, TaskFilters, TaskPriority } from '../entities/Task';
import { UpdateTaskInput } from '../schemas/TaskSchema';

// "a" é o alias (ou nome) da tabela na query
const columns = (a: string) => `${a}.id,
  ${a}.project_id   AS "projectId",
  ${a}.title, ${a}.description, ${a}.status, ${a}.priority,
  ${a}.assignee_id  AS "assigneeId",
  ${a}.created_by   AS "createdBy",
  ${a}.due_date     AS "dueDate",
  ${a}.completed_at AS "completedAt",
  ${a}.created_at   AS "createdAt",
  ${a}.updated_at   AS "updatedAt"`;

  // Colunas que podem ser atualizadas (lista fixa)
  const UPDATE_COLUMNS = {
  title: 'title',
  description: 'description',
  status: 'status',
  priority: 'priority',
  assigneeId: 'assignee_id',
  dueDate: 'due_date',
  completedAt: 'completed_at',
};

// Ordenação: o valor vem de um enum validado pelo Zod e é mapeado aqui para SQL fixo,
// então nada digitado pelo usuário entra na query.
const SORT_SQL = {
  createdAt: 't.created_at',
  dueDate: 't.due_date',
  priority: `CASE t.priority WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END`,
} as const;

export type NewTask = {
  projectId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null; // ISO 8601; o PostgreSQL converte para timestamptz
  createdBy: string;
};

// Alterações aceitas no update: os campos da API + completedAt (controlado só pelo service)
export type TaskChanges = UpdateTaskInput & { completedAt?: Date | null };

export class TaskRepository {
  // Faz JOIN com projects para garantir que a tarefa pertence a um projeto DESTA organização
  findById(
    organizationId: string,
    projectId: string,
    taskId: string,
    executor?: Queryable,
  ): Promise<Task | null> {
    return queryOne<Task>(
      `SELECT ${columns('t')}
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
        WHERE t.id = $1 AND t.project_id = $2 AND p.organization_id = $3`,
      [taskId, projectId, organizationId],
      executor,
    );
  }

  // O service já confirmou que o projeto pertence à organização antes de chamar este método
  async list(
    projectId: string,
    filters: TaskFilters,
    { limit, offset }: PaginationParams,
  ): Promise<PagedResult<Task>> {
    const conditions = ['t.project_id = $1'];
    const params: unknown[] = [projectId];

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`t.status = $${params.length}`);
    }
    if (filters.priority) {
      params.push(filters.priority);
      conditions.push(`t.priority = $${params.length}`);
    }
    if (filters.assigneeId) {
      params.push(filters.assigneeId);
      conditions.push(`t.assignee_id = $${params.length}`);
    }
    if (filters.search) {
      params.push(filters.search);
      // Mesma expressão do índice GIN criado na migration 006 (assim o índice é usado).
      // websearch_to_tsquery aceita texto livre do usuário sem quebrar com símbolos.
      conditions.push(
        `to_tsvector('portuguese', t.title || ' ' || coalesce(t.description, ''))
           @@ websearch_to_tsquery('portuguese', $${params.length})`,
      );
    }

    const where = conditions.join(' AND ');
    const direction = filters.order === 'asc' ? 'ASC' : 'DESC';

    const [items, count] = await Promise.all([
      query<Task>(
        `SELECT ${columns('t')}
           FROM tasks t
          WHERE ${where}
          ORDER BY ${SORT_SQL[filters.sortBy]} ${direction} NULLS LAST, t.id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      ),
      query<{ count: string }>(`SELECT count(*) FROM tasks t WHERE ${where}`, params),
    ]);

    return { items: items.rows, total: Number(count.rows[0]?.count ?? 0) };
  }

  async create(data: NewTask, executor?: Queryable): Promise<Task> {
    const task = await queryOne<Task>(
      `INSERT INTO tasks (project_id, title, description, priority, assignee_id, due_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${columns('tasks')}`,
      [data.projectId, data.title, data.description, data.priority, data.assigneeId, data.dueDate, data.createdBy],
      executor,
    );
    return task as Task;
  }

  async update(
    projectId: string,
    taskId: string,
    changes: TaskChanges,
    executor?: Queryable,
  ): Promise<Task | null> {
    const set = buildUpdateSet(changes, UPDATE_COLUMNS);

    if (!set) {
      return queryOne<Task>(
        `SELECT ${columns('t')} FROM tasks t WHERE t.id = $1 AND t.project_id = $2`,
        [taskId, projectId],
        executor,
      );
    }

    const n = set.values.length;
    return queryOne<Task>(
      `UPDATE tasks SET ${set.sql}
        WHERE id = $${n + 1} AND project_id = $${n + 2}
        RETURNING ${columns('tasks')}`,
      [...set.values, taskId, projectId],
      executor,
    );
  }

  // true se removeu. O ON DELETE CASCADE apaga os comentários da tarefa.
  async delete(projectId: string, taskId: string, executor?: Queryable): Promise<boolean> {
    const result = await query('DELETE FROM tasks WHERE id = $1 AND project_id = $2', [taskId, projectId], executor);
    return (result.rowCount ?? 0) > 0;
  }
}