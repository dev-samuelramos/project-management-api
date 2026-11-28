import { withTransaction } from '../../../shared/database/transaction';
import { AppError } from '../../../shared/errors/AppError';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { RequestContext } from '../../audit/entities/AuditLog';
import { AuditService } from '../../audit/services/AuditService';
import { Actor } from '../../memberships/entities/Membership';
import { MembershipRepository } from '../../memberships/repositories/MembershipRepository';
import { Organization, OrganizationWithRole } from '../entities/Organization';
import { OrganizationRepository } from '../repositories/OrganizationRepository';
import { CreateOrganizationInput, UpdateOrganizationInput } from '../schemas/OrganizationSchema';

// "Minha Empresa Ltda!" → "minha-empresa-ltda"
function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')     // tudo que não é letra/número vira hífen
    .replace(/^-+|-+$/g, '')         // sem hífen nas pontas
    .slice(0, 80)
    .replace(/-+$/, '');
}

export class OrganizationService {
  constructor(
    private readonly organizationRepository: OrganizationRepository,
    private readonly membershipRepository: MembershipRepository,
    private readonly auditService: AuditService,
  ) {}

  // Cria a organização E já torna quem criou o OWNER, na mesma transação:
  // se qualquer passo falhar, nada é gravado.
  async create(userId: string, data: CreateOrganizationInput, context: RequestContext): Promise<Organization> {
    const slug = data.slug ?? slugify(data.name);

    if (slug.length < 3) {
      throw AppError.badRequest('Não foi possível gerar um slug a partir do nome. Informe um slug manualmente');
    }
    if (await this.organizationRepository.findBySlug(slug)) {
      throw AppError.conflict(`O slug "${slug}" já está em uso`);
    }

    return withTransaction(async (client) => {
      const organization = await this.organizationRepository.create(
        { name: data.name, slug, ownerId: userId },
        client,
      );

      await this.membershipRepository.create(
        { organizationId: organization.id, userId, role: 'OWNER' },
        client,
      );

      await this.auditService.log(
        { userId, organizationId: organization.id, ...context },
        'organization.created',
        'organization',
        organization.id,
        { name: organization.name, slug },
        client,
      );

      return organization;
    });
  }

  listForUser(userId: string, pagination: PaginationParams): Promise<PagedResult<OrganizationWithRole>> {
    return this.organizationRepository.listByUser(userId, pagination);
  }

  async getById(actor: Actor): Promise<Organization> {
    const organization = await this.organizationRepository.findById(actor.organizationId);
    if (!organization) throw AppError.notFound('Organização não encontrada');
    return organization;
  }

  async update(actor: Actor, data: UpdateOrganizationInput): Promise<Organization> {
    const organization = await this.organizationRepository.update(actor.organizationId, data);
    if (!organization) throw AppError.notFound('Organização não encontrada');

    await this.auditService.log(actor, 'organization.updated', 'organization', organization.id, { name: data.name });
    return organization;
  }

  async remove(actor: Actor): Promise<void> {
    const organization = await this.organizationRepository.findById(actor.organizationId);
    if (!organization) throw AppError.notFound('Organização não encontrada');

    await this.organizationRepository.delete(actor.organizationId);

    // A organização deixou de existir, então o registro fica sem organization_id
    // e guarda o id/nome no metadata para podermos rastrear depois.
    await this.auditService.record({
      organizationId: null,
      actorId: actor.userId,
      action: 'organization.deleted',
      entityType: 'organization',
      entityId: organization.id,
      metadata: { name: organization.name, slug: organization.slug },
      ipAddress: actor.ipAddress,
      requestId: actor.requestId,
    });
  }
}