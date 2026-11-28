import { createTeam, Team } from '../factories/organization.factory';
import { createTestUser } from '../helpers/createTestUser';
import { API, createTestClient, fieldsOf } from '../helpers/testApp';
import { getAuditLogs, useTestDatabase } from '../helpers/testDatabase';

const api = createTestClient();
useTestDatabase();

describe('Membros: /organizations/:orgId/members', () => {
  let team: Team;

  const membersUrl = (suffix = '') => `${API}/organizations/${team.organization.id}/members${suffix}`;

  beforeEach(async () => {
    team = await createTeam();
  });

  // ------------------------------------------------------------ listar
  describe('GET /', () => {
    it('qualquer membro (até VIEWER) lista o time com nome e e-mail', async () => {
      const res = await api.get(membersUrl()).set(team.viewer.auth);

      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(4); // owner, admin, member, viewer
      expect(res.body.data[0]).toEqual(
        expect.objectContaining({ role: expect.any(String), userName: expect.any(String), userEmail: expect.any(String) }),
      );
    });

    it('404 para quem não é membro', async () => {
      const res = await api.get(membersUrl()).set(team.outsider.auth);

      expect(res.status).toBe(404);
    });
  });

  // ------------------------------------------------------------ adicionar
  describe('POST /', () => {
    it('OWNER adiciona alguém pelo e-mail (papel padrão MEMBER) e a pessoa ganha acesso', async () => {
      const res = await api.post(membersUrl()).set(team.owner.auth).send({ email: team.outsider.user.email });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ userId: team.outsider.user.id, role: 'MEMBER' });

      const access = await api.get(membersUrl()).set(team.outsider.auth);
      expect(access.status).toBe(200);
    });

    it('aceita o e-mail com maiúsculas e espaços', async () => {
      const res = await api
        .post(membersUrl())
        .set(team.owner.auth)
        .send({ email: `  ${team.outsider.user.email.toUpperCase()}  `, role: 'VIEWER' });

      expect(res.status).toBe(201);
      expect(res.body.role).toBe('VIEWER');
    });

    it('ADMIN adiciona VIEWER, mas NÃO consegue criar outro ADMIN (403)', async () => {
      const asViewer = await api
        .post(membersUrl())
        .set(team.admin.auth)
        .send({ email: team.outsider.user.email, role: 'VIEWER' });
      expect(asViewer.status).toBe(201);

      const another = await createTestUser();
      const asAdmin = await api
        .post(membersUrl())
        .set(team.admin.auth)
        .send({ email: another.user.email, role: 'ADMIN' });
      expect(asAdmin.status).toBe(403);
    });

    it.each(['member', 'viewer'] as const)('%s NÃO adiciona membros (403)', async (who) => {
      const res = await api.post(membersUrl()).set(team[who].auth).send({ email: team.outsider.user.email });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('404 quando não existe usuário com o e-mail', async () => {
      const res = await api.post(membersUrl()).set(team.owner.auth).send({ email: 'ninguem@example.com' });

      expect(res.status).toBe(404);
    });

    it('409 quando a pessoa já é membro', async () => {
      const res = await api.post(membersUrl()).set(team.owner.auth).send({ email: team.member.user.email });

      expect(res.status).toBe(409);
    });

    it('400 ao tentar atribuir OWNER (o dono nasce com a organização)', async () => {
      const res = await api
        .post(membersUrl())
        .set(team.owner.auth)
        .send({ email: team.outsider.user.email, role: 'OWNER' });

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('body.role');
    });
  });

  // ------------------------------------------------------------ alterar papel
  describe('PATCH /:userId', () => {
    it('OWNER promove MEMBER a ADMIN e a mudança é auditada com o antes e o depois', async () => {
      const res = await api
        .patch(membersUrl(`/${team.member.user.id}`))
        .set(team.owner.auth)
        .send({ role: 'ADMIN' });

      expect(res.status).toBe(200);
      expect(res.body.role).toBe('ADMIN');

      const logs = await getAuditLogs('member.role_changed');
      expect(logs).toHaveLength(1);
      expect(logs[0]?.metadata).toMatchObject({ userId: team.member.user.id, from: 'MEMBER', to: 'ADMIN' });
    });

    it('ADMIN rebaixa MEMBER para VIEWER (papel menor que o dele)', async () => {
      const res = await api
        .patch(membersUrl(`/${team.member.user.id}`))
        .set(team.admin.auth)
        .send({ role: 'VIEWER' });

      expect(res.status).toBe(200);
      expect(res.body.role).toBe('VIEWER');
    });

    it('ADMIN NÃO promove ninguém a ADMIN (papel igual ao dele) (403)', async () => {
      const res = await api
        .patch(membersUrl(`/${team.member.user.id}`))
        .set(team.admin.auth)
        .send({ role: 'ADMIN' });

      expect(res.status).toBe(403);
    });

    it('ninguém altera o próprio papel (403)', async () => {
      const res = await api
        .patch(membersUrl(`/${team.owner.user.id}`))
        .set(team.owner.auth)
        .send({ role: 'ADMIN' });

      expect(res.status).toBe(403);
    });

    it('MEMBER não altera papéis (403)', async () => {
      const res = await api
        .patch(membersUrl(`/${team.viewer.user.id}`))
        .set(team.member.auth)
        .send({ role: 'MEMBER' });

      expect(res.status).toBe(403);
    });

    it('404 para quem não é membro da organização', async () => {
      const res = await api
        .patch(membersUrl(`/${team.outsider.user.id}`))
        .set(team.owner.auth)
        .send({ role: 'MEMBER' });

      expect(res.status).toBe(404);
    });

    it('400 para um papel inválido ou OWNER', async () => {
      const owner = await api
        .patch(membersUrl(`/${team.member.user.id}`))
        .set(team.owner.auth)
        .send({ role: 'OWNER' });
      const invalid = await api
        .patch(membersUrl(`/${team.member.user.id}`))
        .set(team.owner.auth)
        .send({ role: 'CHEFE' });

      expect(owner.status).toBe(400);
      expect(invalid.status).toBe(400);
    });
  });

  // ------------------------------------------------------------ remover
  describe('DELETE /:userId', () => {
    it('OWNER remove um membro (204) e ele perde o acesso', async () => {
      const res = await api.delete(membersUrl(`/${team.member.user.id}`)).set(team.owner.auth);
      expect(res.status).toBe(204);

      const access = await api.get(membersUrl()).set(team.member.auth);
      expect(access.status).toBe(404);

      const logs = await getAuditLogs('member.removed');
      expect(logs).toHaveLength(1);
    });

    it('ADMIN remove MEMBER e VIEWER', async () => {
      const member = await api.delete(membersUrl(`/${team.member.user.id}`)).set(team.admin.auth);
      const viewer = await api.delete(membersUrl(`/${team.viewer.user.id}`)).set(team.admin.auth);

      expect(member.status).toBe(204);
      expect(viewer.status).toBe(204);
    });

    it('o proprietário NÃO pode ser removido (403), nem por um ADMIN', async () => {
      const res = await api.delete(membersUrl(`/${team.owner.user.id}`)).set(team.admin.auth);

      expect(res.status).toBe(403);
    });

    it('o proprietário também não consegue "sair" da própria organização (403)', async () => {
      const res = await api.delete(membersUrl(`/${team.owner.user.id}`)).set(team.owner.auth);

      expect(res.status).toBe(403);
    });

    it('MEMBER não remove outras pessoas (403)', async () => {
      const res = await api.delete(membersUrl(`/${team.viewer.user.id}`)).set(team.member.auth);

      expect(res.status).toBe(403);
    });

    it.each(['member', 'viewer'] as const)('%s pode SAIR da organização (204)', async (who) => {
      const res = await api.delete(membersUrl(`/${team[who].user.id}`)).set(team[who].auth);

      expect(res.status).toBe(204);
      expect(await getAuditLogs('member.left')).toHaveLength(1);

      const access = await api.get(membersUrl()).set(team[who].auth);
      expect(access.status).toBe(404);
    });

    it('404 para quem não é membro', async () => {
      const res = await api.delete(membersUrl(`/${team.outsider.user.id}`)).set(team.owner.auth);

      expect(res.status).toBe(404);
    });
  });
});