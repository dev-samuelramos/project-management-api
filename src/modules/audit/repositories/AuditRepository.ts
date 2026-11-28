import { query, Queryable } from '../../../shared/database/query';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { AuditLog, NewAuditLog } from '../entities/AuditLog';


export class AuditRepository {
    // Grava um registro. O executor opcional permite gravar dentro de uma transação.
    async insert(entry: NewAuditLog, executor?: Queryable): Promise<void> {
        await query(
      `INSERT INTO audit_logs
         (organization_id, actor_id, action, entity_type, entity_id, metadata, ip_address, request_id)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
      [
        entry.organizationId ?? null,
        entry.actorId ?? null,
        entry.action,
        entry.entityType,
        entry.entityId ?? null,
        JSON.stringify(entry.metadata ?? {}), // objeto → texto JSON → jsonb
        entry.ipAddress ?? null,
        entry.requestId ?? null,
      ],
      executor,
    );
    }

     // Lista os registros de uma organização, do mais novo para o mais antigo
     async listByOrganization(
    organizationId: string,
    { limit, offset }: PaginationParams,
  ): Promise<PagedResult<AuditLog>> {
    const [items, count] = await Promise.all([
      query<AuditLog>(
        `SELECT id,
                organization_id AS "organizationId",
                actor_id        AS "actorId",
                action,
                entity_type     AS "entityType",
                entity_id       AS "entityId",
                metadata,
                host(ip_address) AS "ipAddress",   -- host() devolve o IP sem a máscara (/32)
                request_id      AS "requestId",
                created_at      AS "createdAt"
           FROM audit_logs
          WHERE organization_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT $2 OFFSET $3`,
        [organizationId, limit, offset],
      ),
      query<{ count: string }>('SELECT count(*) FROM audit_logs WHERE organization_id = $1', [organizationId]),
    ]);


     // count(*) volta como string (bigint), por isso o Number()
     return  { items: items.rows, total: Number(count.rows[0]?.count ?? 0) };
  }
}