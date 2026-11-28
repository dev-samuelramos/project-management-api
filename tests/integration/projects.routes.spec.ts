import { Project } from '../../src/modules/projects/entities/Project';
import { createOrganization, createTeam, Team } from '../factories/organization.factory';
import { createProject } from '../factories/project.factory';
import { createTask } from '../factories/task.factory';
import { createTestUser } from '../helpers/createTestUser';
import { API, createTestClient, fieldsOf } from '../helpers/testApp';
import { countRows, getAuditLogs, useTestDatabase } from '../helpers/testDatabase';

const api = createTestClient();
useTestDatabase();

describe('Projetos: /organizations/:orgId/projects', () => {
  let team: Team;

  const projectsUrl = (suffix = '') => `${API}/organizations/${team.organization.id}/projects${suffix}`;

  beforeEach(async () => {
    team = await createTeam(); // roda DEPOIS da limpeza do useTestDatabase (ordem de registro)
  });

  // ------------------------------------------------------------ acesso
  describe('controle de acesso à organização', () => {
    it('401 sem token', async () => {
      const res = await api.get(projectsUrl());

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('TOKEN_MISSING');
    });

    it('404 para quem não é membro (não revela que a organização existe)', async () => {
      const res = await api.get(projectsUrl()).set(team.outsider.auth);

      expect(res.status).toBe(404);
    });

    it('400 quando o orgId não é um UUID', async () => {
      const res = await api.get(`${API}/organizations/abc/projects`).set(team.owner.auth);

      expect(res.status).toBe(400);
    });
  });

  // ------------------------------------------------------------ listar
  describe('GET /', () => {
    it.each(['owner', 'admin', 'member', 'viewer'] as const)('%s pode listar', async (who) => {
      await createProject(team.organization.id, team.owner.user.id);

      const res = await api.get(projectsUrl()).set(team[who].auth);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('pagina e informa o meta', async () => {
      for (let i = 0; i < 3; i += 1) {
        await createProject(team.organization.id, team.owner.user.id);
      }

      const res = await api.get(projectsUrl('?limit=2&page=1')).set(team.owner.auth);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2, hasNextPage: true });

      const page2 = await api.get(projectsUrl('?limit=2&page=2')).set(team.owner.auth);
      expect(page2.body.data).toHaveLength(1);
      expect(page2.body.meta.hasNextPage).toBe(false);
    });

    it('filtra por status', async () => {
      await createProject(team.organization.id, team.owner.user.id, { status: 'ACTIVE' });
      await createProject(team.organization.id, team.owner.user.id, { status: 'ARCHIVED' });

      const res = await api.get(projectsUrl('?status=ARCHIVED')).set(team.owner.auth);

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].status).toBe('ARCHIVED');
    });

    it('busca por parte do nome, sem diferenciar maiúsculas', async () => {
      await createProject(team.organization.id, team.owner.user.id, { name: 'Site Novo' });
      await createProject(team.organization.id, team.owner.user.id, { name: 'App Mobile' });

      const res = await api.get(projectsUrl('?search=site')).set(team.owner.auth);

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('Site Novo');
    });

    it('trata % da busca como texto literal (não como curinga)', async () => {
      await createProject(team.organization.id, team.owner.user.id, { name: 'Alpha' });
      await createProject(team.organization.id, team.owner.user.id, { name: 'Beta' });

      const res = await api.get(projectsUrl('?search=%25')).set(team.owner.auth); // %25 = "%"

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(0);
    });

    it('NÃO mostra projetos de outra organização', async () => {
      const otherOwner = await createTestUser();
      const otherOrg = await createOrganization(otherOwner.user);
      await createProject(otherOrg.id, otherOwner.user.id, { name: 'Segredo da outra empresa' });
      await createProject(team.organization.id, team.owner.user.id, { name: 'Meu projeto' });

      const res = await api.get(projectsUrl()).set(team.owner.auth);

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('Meu projeto');
    });

    it('recusa limit acima de 100 (400)', async () => {
      const res = await api.get(projectsUrl('?limit=1000')).set(team.owner.auth);

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('query.limit');
    });
  });

  // ------------------------------------------------------------ criar
  describe('POST /', () => {
    it.each(['owner', 'admin'] as const)('%s cria o projeto (201)', async (who) => {
      const res = await api
        .post(projectsUrl())
        .set(team[who].auth)
        .send({ name: 'Site novo', description: 'Redesign', startDate: '2026-12-01', dueDate: '2027-03-01' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        name: 'Site novo',
        status: 'ACTIVE', // padrão
        organizationId: team.organization.id,
        createdBy: team[who].user.id,
        startDate: '2026-12-01', // data pura, sem horário nem fuso
        dueDate: '2027-03-01',
      });
    });

    it.each(['member', 'viewer'] as const)('%s NÃO cria projetos (403)', async (who) => {
      const res = await api.post(projectsUrl()).set(team[who].auth).send({ name: 'Site novo' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(await countRows('projects')).toBe(0);
    });

    it('registra a ação na auditoria', async () => {
      const res = await api.post(projectsUrl()).set(team.admin.auth).send({ name: 'Site novo' });

      const logs = await getAuditLogs('project.created');
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({
        actorId: team.admin.user.id,
        entityId: res.body.id,
        organizationId: team.organization.id,
      });
    });

    it('409 para nome repetido na mesma organização', async () => {
      await createProject(team.organization.id, team.owner.user.id, { name: 'Site novo' });

      const res = await api.post(projectsUrl()).set(team.owner.auth).send({ name: 'Site novo' });

      expect(res.status).toBe(409);
    });

    it('aceita o mesmo nome em organizações diferentes', async () => {
      const otherOwner = await createTestUser();
      const otherOrg = await createOrganization(otherOwner.user);
      await createProject(otherOrg.id, otherOwner.user.id, { name: 'Site novo' });

      const res = await api.post(projectsUrl()).set(team.owner.auth).send({ name: 'Site novo' });

      expect(res.status).toBe(201);
    });

    it('400 quando a entrega é anterior ao início', async () => {
      const res = await api
        .post(projectsUrl())
        .set(team.owner.auth)
        .send({ name: 'Site novo', startDate: '2026-12-10', dueDate: '2026-12-01' });

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('body.dueDate');
    });

    it('400 para data fora do formato AAAA-MM-DD ou inexistente', async () => {
      const wrongFormat = await api.post(projectsUrl()).set(team.owner.auth).send({ name: 'Site novo', startDate: 'amanhã' });
      const impossible = await api.post(projectsUrl()).set(team.owner.auth).send({ name: 'Site novo', startDate: '2026-02-30' });

      expect(wrongFormat.status).toBe(400);
      expect(impossible.status).toBe(400);
    });

    it('400 sem o nome', async () => {
      const res = await api.post(projectsUrl()).set(team.owner.auth).send({});

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('body.name');
    });
  });

  // ------------------------------------------------------------ detalhe
  describe('GET /:projectId', () => {
    let project: Project;

    beforeEach(async () => {
      project = await createProject(team.organization.id, team.owner.user.id);
    });

    it('viewer consegue ler o projeto', async () => {
      const res = await api.get(projectsUrl(`/${project.id}`)).set(team.viewer.auth);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(project.id);
    });

    it('404 para um projeto que não existe', async () => {
      const res = await api
        .get(projectsUrl('/99999999-9999-4999-8999-999999999999'))
        .set(team.owner.auth);

      expect(res.status).toBe(404);
    });

    it('404 ao pedir um projeto de OUTRA organização usando o seu orgId (isolamento)', async () => {
      const otherOwner = await createTestUser();
      const otherOrg = await createOrganization(otherOwner.user);
      const foreignProject = await createProject(otherOrg.id, otherOwner.user.id);

      const res = await api.get(projectsUrl(`/${foreignProject.id}`)).set(team.owner.auth);

      expect(res.status).toBe(404);
    });

    it('400 quando o projectId não é um UUID', async () => {
      const res = await api.get(projectsUrl('/abc')).set(team.owner.auth);

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('params.projectId');
    });
  });

  // ------------------------------------------------------------ atualizar
  describe('PATCH /:projectId', () => {
    let project: Project;

    beforeEach(async () => {
      project = await createProject(team.organization.id, team.owner.user.id, {
        name: 'Antigo',
        startDate: '2026-12-01',
        dueDate: '2027-03-01',
      });
    });

    it('admin atualiza nome e status', async () => {
      const res = await api
        .patch(projectsUrl(`/${project.id}`))
        .set(team.admin.auth)
        .send({ name: 'Novo nome', status: 'ON_HOLD' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ name: 'Novo nome', status: 'ON_HOLD' });
    });

    it.each(['member', 'viewer'] as const)('%s NÃO atualiza (403)', async (who) => {
      const res = await api.patch(projectsUrl(`/${project.id}`)).set(team[who].auth).send({ name: 'Invasão' });

      expect(res.status).toBe(403);
    });

    it('400 com corpo vazio', async () => {
      const res = await api.patch(projectsUrl(`/${project.id}`)).set(team.owner.auth).send({});

      expect(res.status).toBe(400);
    });

    it('limpa a data de entrega com null', async () => {
      const res = await api.patch(projectsUrl(`/${project.id}`)).set(team.owner.auth).send({ dueDate: null });

      expect(res.status).toBe(200);
      expect(res.body.dueDate).toBeNull();
      expect(res.body.startDate).toBe('2026-12-01'); // o resto permanece
    });

    it('confere a entrega contra o início JÁ salvo (400)', async () => {
      // Só dueDate foi enviado, mas cai antes do startDate existente (2026-12-01)
      const res = await api.patch(projectsUrl(`/${project.id}`)).set(team.owner.auth).send({ dueDate: '2026-11-01' });

      expect(res.status).toBe(400);
    });

    it('409 ao renomear para um nome já usado por outro projeto', async () => {
      await createProject(team.organization.id, team.owner.user.id, { name: 'Ocupado' });

      const res = await api.patch(projectsUrl(`/${project.id}`)).set(team.owner.auth).send({ name: 'Ocupado' });

      expect(res.status).toBe(409);
    });

    it('permite reenviar o próprio nome sem dar conflito', async () => {
      const res = await api
        .patch(projectsUrl(`/${project.id}`))
        .set(team.owner.auth)
        .send({ name: 'Antigo', description: 'Só a descrição mudou' });

      expect(res.status).toBe(200);
    });
  });

  // ------------------------------------------------------------ apagar
  describe('DELETE /:projectId', () => {
    let project: Project;

    beforeEach(async () => {
      project = await createProject(team.organization.id, team.owner.user.id);
    });

    it('admin apaga o projeto (204) e as tarefas vão junto (cascade)', async () => {
      await createTask(project.id, team.owner.user.id);
      await createTask(project.id, team.owner.user.id);

      const res = await api.delete(projectsUrl(`/${project.id}`)).set(team.admin.auth);

      expect(res.status).toBe(204);
      expect(await countRows('projects')).toBe(0);
      expect(await countRows('tasks')).toBe(0);

      const after = await api.get(projectsUrl(`/${project.id}`)).set(team.admin.auth);
      expect(after.status).toBe(404);
    });

    it.each(['member', 'viewer'] as const)('%s NÃO apaga (403)', async (who) => {
      const res = await api.delete(projectsUrl(`/${project.id}`)).set(team[who].auth);

      expect(res.status).toBe(403);
      expect(await countRows('projects')).toBe(1);
    });

    it('404 para um projeto inexistente', async () => {
      const res = await api
        .delete(projectsUrl('/99999999-9999-4999-8999-999999999999'))
        .set(team.owner.auth);

      expect(res.status).toBe(404);
    });
  });
});