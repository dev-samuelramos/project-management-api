import { AppError } from '../../../shared/errors/AppError';
import { ErrorCodes } from '../../../shared/errors/ErrorCodes';
import { MembershipRole, PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { AuditService } from '../../audit/services/AuditService';
import { UserRepository } from '../../users/repositories/UserRepository';
import { Actor, Member, Membership, ROLE_RANK } from '../entities/Membership';
import { MembershipRepository } from '../repositories/MembershipRepository';
import { AddMemberInput, UpdateMemberRoleInput } from '../schemas/MembershipSchema';

export class MembershipService {
  constructor(
    private readonly membershipRepository: MembershipRepository,
    private readonly userRepository: UserRepository,
    private readonly auditService: AuditService,
  ) {}

  list(actor: Actor, pagination: PaginationParams): Promise<PagedResult<Member>> {
    return this.membershipRepository.listByOrganization(actor.organizationId, pagination);
  }

  // Adiciona ao time um usuário que já tem conta (procurado pelo e-mail)
  async add(actor: Actor, data: AddMemberInput): Promise<Membership> {
    this.assertOutranks(actor.role, data.role); // não pode atribuir papel igual ou maior que o seu

    const user = await this.userRepository.findByEmail(data.email);
    if (!user || !user.isActive) throw AppError.notFound('Nenhum usuário encontrado com este e-mail');

    const existing = await this.membershipRepository.findByOrgAndUser(actor.organizationId, user.id);
    if (existing) throw AppError.conflict('Este usuário já é membro da organização');

    const membership = await this.membershipRepository.create({
      organizationId: actor.organizationId,
      userId: user.id,
      role: data.role,
    });

    await this.auditService.log(actor, 'member.added', 'membership', membership.id, {
      userId: user.id,
      role: data.role,
    });
    return membership;
  }

  async updateRole(actor: Actor, targetUserId: string, data: UpdateMemberRoleInput): Promise<Membership> {
    const target = await this.membershipRepository.findByOrgAndUser(actor.organizationId, targetUserId);
    if (!target) throw AppError.notFound('Membro não encontrado');

    if (target.userId === actor.userId) throw AppError.forbidden('Você não pode alterar o seu próprio papel');

    // Precisa superar tanto o papel ATUAL do alvo quanto o NOVO papel
    this.assertOutranks(actor.role, target.role, data.role);

    const updated = await this.membershipRepository.updateRole(actor.organizationId, targetUserId, data.role);
    if (!updated) throw AppError.notFound('Membro não encontrado');

    await this.auditService.log(actor, 'member.role_changed', 'membership', updated.id, {
      userId: targetUserId,
      from: target.role,
      to: data.role,
    });
    return updated;
  }

  // Remove um membro. Qualquer um pode SAIR da organização, exceto o OWNER.
  async remove(actor: Actor, targetUserId: string): Promise<void> {
    const target = await this.membershipRepository.findByOrgAndUser(actor.organizationId, targetUserId);
    if (!target) throw AppError.notFound('Membro não encontrado');

    if (target.role === 'OWNER') throw AppError.forbidden('O proprietário não pode ser removido');

    const isSelf = target.userId === actor.userId;
    if (!isSelf) {
      // Remover OUTRA pessoa: só OWNER/ADMIN, e apenas quem tem papel menor que o seu
      if (actor.role !== 'OWNER' && actor.role !== 'ADMIN') {
        throw AppError.forbidden('Seu papel não permite remover membros');
      }
      this.assertOutranks(actor.role, target.role);
    }

    await this.membershipRepository.delete(actor.organizationId, targetUserId);

    await this.auditService.log(
      actor,
      isSelf ? 'member.left' : 'member.removed',
      'membership',
      target.id,
      { userId: targetUserId, role: target.role },
    );
  }

  // Garante que o papel de quem executa é MAIOR que todos os papéis informados
  private assertOutranks(actorRole: MembershipRole, ...roles: MembershipRole[]): void {
    if (roles.some((role) => ROLE_RANK[role] >= ROLE_RANK[actorRole])) {
      throw AppError.forbidden('Seu papel não permite esta ação', );
    }
  }
}