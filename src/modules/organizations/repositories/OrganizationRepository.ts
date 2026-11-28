import { query, queryOne, Queryable } from '../../../shared/database/query';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { Organization, OrganizationWithRole } from '../entities/Organization';

const columns = (a: string) => `${a}.id, ${a}.name, ${a}.slug,
  ${a}.owner_id   AS "ownerId",
  ${a}.created_at AS "createdAt",
  ${a}.updated_at AS "updatedAt"`;

export type NewOrganization = { name: string; slug: string; ownerId: string };

export class OrganizationRepository {
  findById(id: string, executor?: Queryable): Promise<Organization | null> {
    return queryOne<Organization>(`SELECT ${columns('o')} FROM organizations o WHERE o.id = $1`, [id], executor);
  }

  findBySlug(slug: string, executor?: Queryable): Promise<Organization | null> {
    return queryOne<Organization>(`SELECT ${columns('o')} FROM organizations o WHERE o.slug = $1`, [slug], executor);
  }

  async create(data: NewOrganization, executor?: Queryable): Promise<Organization> {
    const organization = await queryOne<Organization>(
      `INSERT INTO organizations (name, slug, owner_id)
       VALUES ($1, $2, $3)
       RETURNING ${columns('organizations')}`,
      [data.name, data.slug, data.ownerId],
      executor,
    );
    return organization as Organization;
  }

  update(id: string, data: { name: string }, executor?: Queryable): Promise<Organization | null> {
    return queryOne<Organization>(
      `UPDATE organizations SET name = $2 WHERE id = $1 RETURNING ${columns('organizations')}`,
      [id, data.name],
      executor,
    );
  }

  // true se removeu. O ON DELETE CASCADE do banco apaga membros, projetos, tarefas e comentários.
  async delete(id: string, executor?: Queryable): Promise<boolean> {
    const result = await query('DELETE FROM organizations WHERE id = $1', [id], executor);
    return (result.rowCount ?? 0) > 0;
  }

  // Organizações das quais o usuário faz parte, com o papel dele em cada uma
  async listByUser(userId: string, { limit, offset }: PaginationParams): Promise<PagedResult<OrganizationWithRole>> {
    const [items, count] = await Promise.all([
      query<OrganizationWithRole>(
        `SELECT ${columns('o')}, m.role
           FROM organizations o
           JOIN memberships m ON m.organization_id = o.id
          WHERE m.user_id = $1
          ORDER BY o.name, o.id
          LIMIT $2 OFFSET $3`,
        [userId, limit, offset],
      ),
      query<{ count: string }>('SELECT count(*) FROM memberships WHERE user_id = $1', [userId]),
    ]);

    return { items: items.rows, total: Number(count.rows[0]?.count ?? 0) };
  }
}