import { Queryable } from '../../../shared/database/query';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { AuditActor, AuditLog, NewAuditLog } from '../entities/AuditLog';
import { AuditRepository } from '../repositories/AuditRepository';


export class AuditService {
    constructor(private readonly auditRepository: AuditRepository) {}


    // Grava um registro de auditoria.
  // - Sem executor: uma falha na auditoria só vai para o log e NÃO derruba a requisição.
  // - Com executor (dentro de transação): a falha é propagada, para o rollback desfazer tudo.
  async record(entry: NewAuditLog, executor?: Queryable): Promise<void> {
    try {
        await this.auditRepository.insert(entry, executor);
    } catch (error) {
        if (executor) throw error;
        console.error('Falha ao gravar auditoria:', error);
    }
  }


   // Atalho usado pelos services: preenche organização, autor, IP e requestId a partir do actor.
  // Uso: await this.audit.log(actor, 'project.created', 'project', project.id, { name });
  log(
    actor: AuditActor,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata: Record<string, unknown> = {},
    executor?: Queryable,
  ): Promise<void> {
    return this.record(
      {
        organizationId: actor.organizationId,
        actorId: actor.userId,
        action,
        entityType,
        entityId,
        metadata,
        ipAddress: actor.ipAddress,
        requestId: actor.requestId,
      },
      executor,
    );
  }

  list(organizationId: string, pagination: PaginationParams): Promise<PagedResult<AuditLog>> {
    return this.auditRepository.listByOrganization(organizationId, pagination);
  }
  
}