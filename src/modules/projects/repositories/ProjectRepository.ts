import { query, queryOne, Queryable } from '../../../shared/database/query';
import { buildUpdateSet } from '../../../shared/database/buildUpdate';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { Project, ProjectFilters, ProjectStatus } from '../entities/Project';
import { UpdateProjectInput } from '../schemas/ProjectSchema';



// to_char converte "date" para texto AAAA-MM-DD (o driver pg transformaria em Date com fuso)
const COLUMNS = `id,
  organization_id AS "organizationId",
  name, description, status,
  to_char(start_date, 'YYYY-MM-DD') AS "startDate",
  to_char(due_date,   'YYYY-MM-DD') AS "dueDate",
  created_by AS "createdBy",
  created_at AS "createdAt",
  updated_at AS "updatedAt"`;


// Campo do objeto → coluna do banco (lista fixa de colunas que podem ser atualizadas)
const UPDATE_COLUMNS = {
  name: 'name',
  description: 'description',
  status: 'status',
  startDate: 'start_date',
  dueDate: 'due_date',
};

export type NewProject = {
  organizationId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  createdBy: string;
};

// Escapa %, _ e \ para a busca ILIKE tratar o texto do usuário como texto literal
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}


export class ProjectRepository {
  // Sempre filtra pela organização: um projeto de outra organização nunca é encontrado
  findById(organizationId: string, projectId: string, executor?: Queryable): Promise<Project | null> {
    return queryOne<Project>(
      `SELECT ${COLUMNS} FROM projects WHERE id = $1 AND organization_id = $2`,
      [projectId, organizationId],
      executor,
    );
  }

  findByName(organizationId: string, name: string, executor?: Queryable): Promise<Project | null> {
    return queryOne<Project>(
      `SELECT ${COLUMNS} FROM projects WHERE organization_id = $1 AND name = $2`,
      [organizationId, name],
      executor,
    );
  }


   async list(
    organizationId: string,
    filters: ProjectFilters,
    { limit, offset }: PaginationParams,
  ): Promise<PagedResult<Project>> {
    // Monta o WHERE conforme os filtros recebidos; os valores SEMPRE vão em parâmetros ($n)
    const conditions = ['organization_id = $1'];
    const params: unknown[] = [organizationId];

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filters.search) {
      params.push(`%${escapeLike(filters.search)}%`);
      conditions.push(`name ILIKE $${params.length}`);
    }

    const where = conditions.join(' AND ');

    const [items, count] = await Promise.all([
      query<Project>(
        `SELECT ${COLUMNS} FROM projects
          WHERE ${where}
          ORDER BY created_at DESC, id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      ),
      query<{ count: string }>(`SELECT count(*) FROM projects WHERE ${where}`, params),
    ]);

    return { items: items.rows, total: Number(count.rows[0]?.count ?? 0) };
  }

  async create(data: NewProject, executor?: Queryable): Promise<Project> {
    const project = await queryOne<Project>(
      `INSERT INTO projects (organization_id, name, description, status, start_date, due_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${COLUMNS}`,
      [data.organizationId, data.name, data.description, data.status, data.startDate, data.dueDate, data.createdBy],
      executor,
    );
    return project as Project;
  }

  async update(
    organizationId: string,
    projectId: string,
    data: UpdateProjectInput,
    executor?: Queryable,
  ): Promise<Project | null> {
    const set = buildUpdateSet(data, UPDATE_COLUMNS);
    if (!set) return this.findById(organizationId, projectId, executor); // nada a alterar

    const n = set.values.length;
    return queryOne<Project>(
      `UPDATE projects SET ${set.sql}
        WHERE id = $${n + 1} AND organization_id = $${n + 2}
        RETURNING ${COLUMNS}`,
      [...set.values, projectId, organizationId],
      executor,
    );
  }

  // true se removeu. O ON DELETE CASCADE do banco apaga as tarefas e os comentários do projeto.
  async delete(organizationId: string, projectId: string, executor?: Queryable): Promise<boolean> {
    const result = await query(
      'DELETE FROM projects WHERE id = $1 AND organization_id = $2',
      [projectId, organizationId],
      executor,
    );
    return (result.rowCount ?? 0) > 0;
  }
}