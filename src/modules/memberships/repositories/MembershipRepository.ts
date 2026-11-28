import { query, queryOne, Queryable } from '../../../shared/database/query';
import { MembershipRole, PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { Member, Membership } from '../entities/Membership';

// "a" é o alias da tabela na query (assim funciona também em JOINs)
const columns = (a: string) => `${a}.id,
  ${a}.organization_id AS "organizationId",
  ${a}.user_id         AS "userId",
  ${a}.role,
  ${a}.created_at      AS "createdAt",
  ${a}.updated_at      AS "updatedAt"`;

export type NewMembership = { organizationId: string; userId: string; role: MembershipRole };

export class MembershipRepository {
  // Usado pelo loadMembership em TODA requisição protegida por organização
  findByOrgAndUser(organizationId: string, userId: string, executor?: Queryable): Promise<Membership | null> {
    return queryOne<Membership>(
      `SELECT ${columns('m')} FROM memberships m WHERE m.organization_id = $1 AND m.user_id = $2`,
      [organizationId, userId],
      executor,
    );
  }

  async listByOrganization(
    organizationId: string,
    { limit, offset }: PaginationParams,
  ): Promise<PagedResult<Member>> {
    const [items, count] = await Promise.all([
      query<Member>(
        `SELECT ${columns('m')}, u.name AS "userName", u.email AS "userEmail"
           FROM memberships m
           JOIN users u ON u.id = m.user_id
          WHERE m.organization_id = $1
          ORDER BY m.created_at, m.id
          LIMIT $2 OFFSET $3`,
        [organizationId, limit, offset],
      ),
      query<{ count: string }>('SELECT count(*) FROM memberships WHERE organization_id = $1', [organizationId]),
    ]);

    return { items: items.rows, total: Number(count.rows[0]?.count ?? 0) };
  }

  async create(data: NewMembership, executor?: Queryable): Promise<Membership> {
    const membership = await queryOne<Membership>(
      `INSERT INTO memberships (organization_id, user_id, role)
       VALUES ($1, $2, $3)
       RETURNING ${columns('memberships')}`,
      [data.organizationId, data.userId, data.role],
      executor,
    );
    return membership as Membership;
  }

  updateRole(
    organizationId: string,
    userId: string,
    role: MembershipRole,
    executor?: Queryable,
  ): Promise<Membership | null> {
    return queryOne<Membership>(
      `UPDATE memberships SET role = $3
        WHERE organization_id = $1 AND user_id = $2
        RETURNING ${columns('memberships')}`,
      [organizationId, userId, role],
      executor,
    );
  }

  // true se removeu alguma linha
  async delete(organizationId: string, userId: string, executor?: Queryable): Promise<boolean> {
    const result = await query(
      'DELETE FROM memberships WHERE organization_id = $1 AND user_id = $2',
      [organizationId, userId],
      executor,
    );
    return (result.rowCount ?? 0) > 0;
  }
}