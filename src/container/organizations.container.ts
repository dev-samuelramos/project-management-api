import { AuditRepository } from '../modules/audit/repositories/AuditRepository';
import { AuditService } from '../modules/audit/services/AuditService';
import { MembershipController } from '../modules/memberships/controllers/MembershipController';
import { createLoadMembership } from '../modules/memberships/middlewares/loadMembership';
import { MembershipRepository } from '../modules/memberships/repositories/MembershipRepository';
import { MembershipService } from '../modules/memberships/services/MembershipService';
import { OrganizationController } from '../modules/organizations/controllers/OrganizationController';
import { OrganizationRepository } from '../modules/organizations/repositories/OrganizationRepository';
import { OrganizationService } from '../modules/organizations/services/OrganizationService';
import { UserRepository } from '../modules/users/repositories/UserRepository';

type OrganizationsDeps = {
  userRepository: UserRepository;
};

// Agrupa audit + memberships + organizations, que são o "núcleo multi-organização".
// Os módulos projects e tasks dependem do que é devolvido aqui.
export function buildOrganizationsContainer({ userRepository }: OrganizationsDeps) {
  // ---------- audit ----------
  const auditRepository = new AuditRepository();
  const auditService = new AuditService(auditRepository);

  // ---------- memberships ----------
  const membershipRepository = new MembershipRepository();
  const membershipService = new MembershipService(membershipRepository, userRepository, auditService);
  const membershipController = new MembershipController(membershipService);

  // Middleware que descobre o papel do usuário na organização da URL.
  // Todas as rotas aninhadas em /organizations/:orgId/... usam o mesmo.
  const loadMembership = createLoadMembership(membershipRepository);

  // ---------- organizations ----------
  const organizationRepository = new OrganizationRepository();
  const organizationService = new OrganizationService(organizationRepository, membershipRepository, auditService);
  const organizationController = new OrganizationController(organizationService);

  return {
    auditService,
    membershipRepository,
    membershipController,
    loadMembership,
    organizationController,
  };
}