import { MembershipRepository } from '../../src/modules/memberships/repositories/MembershipRepository';
import { Organization } from '../../src/modules/organizations/entities/Organization';
import { OrganizationRepository } from '../../src/modules/organizations/repositories/OrganizationRepository';
import { User } from '../../src/modules/users/entities/User';
import { MembershipRole } from '../../src/shared/interfaces';
import { createTestUser, TestUser } from '../helpers/createTestUser';

const organizationRepository = new OrganizationRepository();
const membershipRepository = new MembershipRepository();

let sequence = 0;

// Cria a organização e já torna o dono um membro com papel OWNER (como a API faz)
export async function createOrganization(
  owner: User,
  overrides: Partial<{ name: string; slug: string }> = {},
): Promise<Organization> {
  sequence += 1;

  const organization = await organizationRepository.create({
    name: overrides.name ?? `Organização ${sequence}`,
    slug: overrides.slug ?? `organizacao-${sequence}`,
    ownerId: owner.id,
  });

  await membershipRepository.create({ organizationId: organization.id, userId: owner.id, role: 'OWNER' });
  return organization;
}

// Adiciona um usuário existente a uma organização com o papel informado
export function addMember(organizationId: string, userId: string, role: MembershipRole) {
  return membershipRepository.create({ organizationId, userId, role });
}

export type Team = {
  organization: Organization;
  owner: TestUser;
  admin: TestUser;
  member: TestUser;
  viewer: TestUser;
  outsider: TestUser; // NÃO pertence à organização
};

// Cenário pronto para testes de permissão: uma organização com um usuário de cada papel
// e mais um usuário "de fora".
export async function createTeam(): Promise<Team> {
  const owner = await createTestUser();
  const admin = await createTestUser();
  const member = await createTestUser();
  const viewer = await createTestUser();
  const outsider = await createTestUser();

  const organization = await createOrganization(owner.user);
  await addMember(organization.id, admin.user.id, 'ADMIN');
  await addMember(organization.id, member.user.id, 'MEMBER');
  await addMember(organization.id, viewer.user.id, 'VIEWER');

  return { organization, owner, admin, member, viewer, outsider };
}