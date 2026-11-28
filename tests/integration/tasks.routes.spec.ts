import { CommentRepository } from '../../src/modules/comments/repositories/CommentRepository';
import { Project } from '../../src/modules/projects/entities/Project';
import { Task } from '../../src/modules/tasks/entities/Task';
import { createOrganization, createTeam, Team } from '../factories/organization.factory';
import { createProject } from '../factories/project.factory';
import { createTask } from '../factories/task.factory';
import { buildUserData } from '../factories/user.factory';
import { createTestUser } from '../helpers/createTestUser';
import { API, createTestClient, fieldsOf } from '../helpers/testApp';
import { countRows, getAuditLogs, useTestDatabase } from '../helpers/testDatabase';

const api = createTestClient();
useTestDatabase();

const commentRepository = new CommentRepository();
const UNKNOWN_ID = '99999999-9999-4999-8999-999999999999';

// ====================================================================================
// Fluxo completo usando SÓ a API (nenhuma factory): conta → organização → projeto →
// tarefa → comentário. Se este teste passa, a espinha dorsal do sistema está de pé.
// ====================================================================================
describe('Fluxo completo (da conta ao comentário)', () => {
  it('percorre todo o caminho feliz', async () => {
    // 1) Cadastro
    const registered = await api.post(`${API}/auth/register`).send(buildUserData());
    expect(registered.status).toBe(201);
    const auth = { Authorization: `Bearer ${registered.body.accessToken}` };

    // 2) Organização (quem cria vira OWNER)
    const org = await api.post(`${API}/organizations`).set(auth).send({ name: 'Minha Empresa' });
    expect(org.status).toBe(201);
    expect(org.body.slug).toBe('minha-empresa'); // gerado a partir do nome

    const mine = await api.get(`${API}/organizations`).set(auth);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0]).toMatchObject({ id: org.body.id, role: 'OWNER' });

    // O mesmo nome gera o mesmo slug: conflito
    const duplicate = await api.post(`${API}/organizations`).set(auth).send({ name: 'Minha Empresa' });
    expect(duplicate.status).toBe(409);

    // 3) Projeto
    const project = await api.post(`${API}/organizations/${org.body.id}/projects`).set(auth).send({ name: 'Site novo' });
    expect(project.status).toBe(201);

    // 4) Tarefa
    const tasksUrl = `${API}/organizations/${org.body.id}/projects/${project.body.id}/tasks`;
    const task = await api.post(tasksUrl).set(auth).send({ title: 'Desenhar a tela de login', priority: 'HIGH' });
    expect(task.status).toBe(201);
    expect(task.body).toMatchObject({ status: 'TODO', priority: 'HIGH', completedAt: null });

    // 5) Mudança de status
    const moved = await api.patch(`${tasksUrl}/${task.body.id}`).set(auth).send({ status: 'IN_PROGRESS' });
    expect(moved.status).toBe(200);
    expect(moved.body.status).toBe('IN_PROGRESS');

    // 6) Comentário
    const comment = await api
      .post(`${tasksUrl}/${task.body.id}/comments`)
      .set(auth)
      .send({ content: 'Primeira versão no Figma.' });
    expect(comment.status).toBe(201);

    // 7) A listagem com filtro enxerga a tarefa
    const list = await api.get(`${tasksUrl}?status=IN_PROGRESS`).set(auth);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(task.body.id);
  });
});

// ====================================================================================
// Tarefas e comentários (cenários de permissão e regras de negócio)
// ====================================================================================
describe('Tarefas: /organizations/:orgId/projects/:projectId/tasks', () => {
  let team: Team;
  let project: Project;

  const tasksUrl = (suffix = '') =>
    `${API}/organizations/${team.organization.id}/projects/${project.id}/tasks${suffix}`;

  beforeEach(async () => {
    team = await createTeam();
    project = await createProject(team.organization.id, team.owner.user.id);
  });

  // ------------------------------------------------------------ listar
  describe('GET /', () => {
    it('viewer consegue listar', async () => {
      await createTask(project.id, team.owner.user.id);

      const res = await api.get(tasksUrl()).set(team.viewer.auth);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('404 para quem não é membro da organização', async () => {
      const res = await api.get(tasksUrl()).set(team.outsider.auth);

      expect(res.status).toBe(404);
    });

    it('404 quando o projeto pertence a OUTRA organização (isolamento)', async () => {
      const otherOwner = await createTestUser();
      const otherOrg = await createOrganization(otherOwner.user);
      const foreignProject = await createProject(otherOrg.id, otherOwner.user.id);
      await createTask(foreignProject.id, otherOwner.user.id);

      // orgId é o NOSSO, mas o projectId é de outra organização
      const url = `${API}/organizations/${team.organization.id}/projects/${foreignProject.id}/tasks`;
      const res = await api.get(url).set(team.owner.auth);

      expect(res.status).toBe(404);
    });

    it('filtra por status, prioridade e responsável', async () => {
      await createTask(project.id, team.owner.user.id, { status: 'IN_PROGRESS', priority: 'HIGH', assigneeId: team.member.user.id });
      await createTask(project.id, team.owner.user.id, { status: 'TODO', priority: 'LOW' });
      await createTask(project.id, team.owner.user.id, { status: 'IN_PROGRESS', priority: 'LOW' });

      const byStatus = await api.get(tasksUrl('?status=IN_PROGRESS')).set(team.owner.auth);
      const byPriority = await api.get(tasksUrl('?priority=LOW')).set(team.owner.auth);
      const byAssignee = await api.get(tasksUrl(`?assigneeId=${team.member.user.id}`)).set(team.owner.auth);
      const combined = await api.get(tasksUrl('?status=IN_PROGRESS&priority=LOW')).set(team.owner.auth);

      expect(byStatus.body.meta.total).toBe(2);
      expect(byPriority.body.meta.total).toBe(2);
      expect(byAssignee.body.meta.total).toBe(1);
      expect(combined.body.meta.total).toBe(1);
    });

    it('busca no título e na descrição (texto completo)', async () => {
      await createTask(project.id, team.owner.user.id, { title: 'Corrigir bug no login' });
      await createTask(project.id, team.owner.user.id, { title: 'Revisar fluxo', description: 'Passa pelo login também' });
      await createTask(project.id, team.owner.user.id, { title: 'Escrever documentação' });

      const res = await api.get(tasksUrl('?search=login')).set(team.owner.auth);

      expect(res.body.meta.total).toBe(2);
    });

    it('ordena por prioridade (URGENT → LOW) e não em ordem alfabética', async () => {
      await createTask(project.id, team.owner.user.id, { priority: 'LOW' });
      await createTask(project.id, team.owner.user.id, { priority: 'URGENT' });
      await createTask(project.id, team.owner.user.id, { priority: 'MEDIUM' });
      await createTask(project.id, team.owner.user.id, { priority: 'HIGH' });

      const res = await api.get(tasksUrl('?sortBy=priority&order=desc')).set(team.owner.auth);

      const priorities = res.body.data.map((task: Task) => task.priority);
      expect(priorities).toEqual(['URGENT', 'HIGH', 'MEDIUM', 'LOW']);
    });

    it('ordena por prazo e deixa as tarefas sem prazo por último', async () => {
      const a = await createTask(project.id, team.owner.user.id, { dueDate: '2027-01-02T12:00:00Z' });
      const b = await createTask(project.id, team.owner.user.id, { dueDate: '2027-01-01T12:00:00Z' });
      const semPrazo = await createTask(project.id, team.owner.user.id);

      const res = await api.get(tasksUrl('?sortBy=dueDate&order=asc')).set(team.owner.auth);

      const ids = res.body.data.map((task: Task) => task.id);
      expect(ids).toEqual([b.id, a.id, semPrazo.id]);
    });

    it('400 para filtros inválidos', async () => {
      const res = await api.get(tasksUrl('?status=NADA&sortBy=titulo')).set(team.owner.auth);

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toEqual(expect.arrayContaining(['query.status', 'query.sortBy']));
    });
  });

  // ------------------------------------------------------------ criar
  describe('POST /', () => {
    it.each(['owner', 'admin', 'member'] as const)('%s cria tarefa (201) com os padrões', async (who) => {
      const res = await api.post(tasksUrl()).set(team[who].auth).send({ title: 'Nova tarefa' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        title: 'Nova tarefa',
        status: 'TODO',
        priority: 'MEDIUM',
        assigneeId: null,
        completedAt: null,
        createdBy: team[who].user.id,
        projectId: project.id,
      });
    });

    it('viewer NÃO cria tarefa (403)', async () => {
      const res = await api.post(tasksUrl()).set(team.viewer.auth).send({ title: 'Nova tarefa' });

      expect(res.status).toBe(403);
      expect(await countRows('tasks')).toBe(0);
    });

    it('grava o prazo informado e audita a criação', async () => {
      const res = await api
        .post(tasksUrl())
        .set(team.member.auth)
        .send({ title: 'Com prazo', dueDate: '2027-01-01T12:00:00Z' });

      expect(res.status).toBe(201);
      expect(new Date(res.body.dueDate).toISOString()).toBe('2027-01-01T12:00:00.000Z');

      const logs = await getAuditLogs('task.created');
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ entityId: res.body.id, actorId: team.member.user.id });
    });

    it('aceita como responsável um membro da organização', async () => {
      const res = await api
        .post(tasksUrl())
        .set(team.owner.auth)
        .send({ title: 'Com responsável', assigneeId: team.member.user.id });

      expect(res.status).toBe(201);
      expect(res.body.assigneeId).toBe(team.member.user.id);
    });

    it('recusa responsável de fora da organização (400)', async () => {
      const res = await api
        .post(tasksUrl())
        .set(team.owner.auth)
        .send({ title: 'Responsável inválido', assigneeId: team.outsider.user.id });

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('body.assigneeId');
    });

    it('recusa responsável com papel VIEWER (400)', async () => {
      const res = await api
        .post(tasksUrl())
        .set(team.owner.auth)
        .send({ title: 'Responsável inválido', assigneeId: team.viewer.user.id });

      expect(res.status).toBe(400);
    });

    it('409 em projeto arquivado', async () => {
      const archived = await createProject(team.organization.id, team.owner.user.id, { status: 'ARCHIVED' });
      const url = `${API}/organizations/${team.organization.id}/projects/${archived.id}/tasks`;

      const res = await api.post(url).set(team.owner.auth).send({ title: 'Não deveria entrar' });

      expect(res.status).toBe(409);
    });

    it('valida título, prioridade e prazo (400)', async () => {
      const res = await api
        .post(tasksUrl())
        .set(team.owner.auth)
        .send({ title: 'A', priority: 'ALTISSIMA', dueDate: '31/12/2026' });

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toEqual(expect.arrayContaining(['body.title', 'body.priority', 'body.dueDate']));
    });
  });

  // ------------------------------------------------------------ detalhe
  describe('GET /:taskId', () => {
    it('devolve a tarefa', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const res = await api.get(tasksUrl(`/${task.id}`)).set(team.viewer.auth);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(task.id);
    });

    it('404 quando a tarefa existe, mas em OUTRO projeto', async () => {
      const otherProject = await createProject(team.organization.id, team.owner.user.id);
      const task = await createTask(otherProject.id, team.owner.user.id);

      const res = await api.get(tasksUrl(`/${task.id}`)).set(team.owner.auth);

      expect(res.status).toBe(404);
    });

    it('404 para uma tarefa inexistente', async () => {
      const res = await api.get(tasksUrl(`/${UNKNOWN_ID}`)).set(team.owner.auth);

      expect(res.status).toBe(404);
    });
  });

  // ------------------------------------------------------------ atualizar
  describe('PATCH /:taskId', () => {
    it('member edita título e prioridade', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const res = await api
        .patch(tasksUrl(`/${task.id}`))
        .set(team.member.auth)
        .send({ title: 'Título novo', priority: 'URGENT' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ title: 'Título novo', priority: 'URGENT' });
    });

    it('viewer NÃO edita (403)', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const res = await api.patch(tasksUrl(`/${task.id}`)).set(team.viewer.auth).send({ title: 'Invasão' });

      expect(res.status).toBe(403);
    });

    it('400 com corpo vazio', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const res = await api.patch(tasksUrl(`/${task.id}`)).set(team.owner.auth).send({});

      expect(res.status).toBe(400);
    });

    describe('máquina de estados', () => {
      it('permite TODO → IN_PROGRESS e audita de/para', async () => {
        const task = await createTask(project.id, team.owner.user.id);

        const res = await api.patch(tasksUrl(`/${task.id}`)).set(team.member.auth).send({ status: 'IN_PROGRESS' });

        expect(res.status).toBe(200);
        expect(res.body.status).toBe('IN_PROGRESS');

        const logs = await getAuditLogs('task.updated');
        expect(logs[0]?.metadata).toMatchObject({ statusFrom: 'TODO', statusTo: 'IN_PROGRESS' });
      });

      it('recusa TODO → DONE (400) e mostra as opções válidas', async () => {
        const task = await createTask(project.id, team.owner.user.id);

        const res = await api.patch(tasksUrl(`/${task.id}`)).set(team.member.auth).send({ status: 'DONE' });

        expect(res.status).toBe(400);
        expect(fieldsOf(res)).toContain('body.status');
        expect(res.body.error.details[0].message).toContain('IN_PROGRESS');
      });

      it('preenche completedAt ao concluir e limpa ao reabrir', async () => {
        const task = await createTask(project.id, team.owner.user.id, { status: 'IN_PROGRESS' });

        const done = await api.patch(tasksUrl(`/${task.id}`)).set(team.member.auth).send({ status: 'DONE' });
        expect(done.body.completedAt).not.toBeNull();

        const reopened = await api.patch(tasksUrl(`/${task.id}`)).set(team.member.auth).send({ status: 'IN_PROGRESS' });
        expect(reopened.body.completedAt).toBeNull();
      });
    });

    it('atribui e remove o responsável', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const assigned = await api
        .patch(tasksUrl(`/${task.id}`))
        .set(team.admin.auth)
        .send({ assigneeId: team.member.user.id });
      expect(assigned.body.assigneeId).toBe(team.member.user.id);

      const removed = await api.patch(tasksUrl(`/${task.id}`)).set(team.admin.auth).send({ assigneeId: null });
      expect(removed.status).toBe(200);
      expect(removed.body.assigneeId).toBeNull();
    });

    it('recusa atribuir a alguém de fora da organização (400)', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const res = await api
        .patch(tasksUrl(`/${task.id}`))
        .set(team.admin.auth)
        .send({ assigneeId: team.outsider.user.id });

      expect(res.status).toBe(400);
    });
  });

  // ------------------------------------------------------------ apagar
  describe('DELETE /:taskId', () => {
    it('ADMIN apaga tarefa criada por outra pessoa (204)', async () => {
      const task = await createTask(project.id, team.member.user.id);

      const res = await api.delete(tasksUrl(`/${task.id}`)).set(team.admin.auth);

      expect(res.status).toBe(204);
      expect(await countRows('tasks')).toBe(0);
    });

    it('MEMBER apaga a tarefa que ele criou (204)', async () => {
      const task = await createTask(project.id, team.member.user.id);

      const res = await api.delete(tasksUrl(`/${task.id}`)).set(team.member.auth);

      expect(res.status).toBe(204);
    });

    it('MEMBER NÃO apaga tarefa criada por outra pessoa (403)', async () => {
      const task = await createTask(project.id, team.admin.user.id);

      const res = await api.delete(tasksUrl(`/${task.id}`)).set(team.member.auth);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(await countRows('tasks')).toBe(1);
    });

    it('VIEWER NÃO apaga (403)', async () => {
      const task = await createTask(project.id, team.owner.user.id);

      const res = await api.delete(tasksUrl(`/${task.id}`)).set(team.viewer.auth);

      expect(res.status).toBe(403);
    });

    it('apagar a tarefa leva os comentários junto (cascade)', async () => {
      const task = await createTask(project.id, team.owner.user.id);
      await commentRepository.create({ taskId: task.id, authorId: team.member.user.id, content: 'Um comentário' });

      await api.delete(tasksUrl(`/${task.id}`)).set(team.admin.auth);

      expect(await countRows('comments')).toBe(0);
    });
  });

  // ------------------------------------------------------------ comentários
  describe('Comentários: /tasks/:taskId/comments', () => {
    let task: Task;

    const commentsUrl = (suffix = '') => `${tasksUrl(`/${task.id}`)}/comments${suffix}`;

    beforeEach(async () => {
      task = await createTask(project.id, team.owner.user.id);
    });

    it('lista em ordem cronológica, com o nome do autor (viewer pode ler)', async () => {
      await commentRepository.create({ taskId: task.id, authorId: team.member.user.id, content: 'Primeiro' });
      await commentRepository.create({ taskId: task.id, authorId: team.admin.user.id, content: 'Segundo' });

      const res = await api.get(commentsUrl()).set(team.viewer.auth);

      expect(res.status).toBe(200);
      expect(res.body.data.map((c: { content: string }) => c.content)).toEqual(['Primeiro', 'Segundo']);
      expect(res.body.data[0].authorName).toBe(team.member.user.name);
    });

    it('member comenta e o texto vem sem espaços nas pontas (201)', async () => {
      const res = await api.post(commentsUrl()).set(team.member.auth).send({ content: '  Olá, time!  ' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ content: 'Olá, time!', authorId: team.member.user.id, taskId: task.id });
    });

    it('viewer NÃO comenta (403)', async () => {
      const res = await api.post(commentsUrl()).set(team.viewer.auth).send({ content: 'Posso?' });

      expect(res.status).toBe(403);
    });

    it('recusa comentário vazio ou só com espaços (400)', async () => {
      const res = await api.post(commentsUrl()).set(team.member.auth).send({ content: '    ' });

      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toContain('body.content');
    });

    it('404 ao comentar numa tarefa que não existe', async () => {
      const res = await api
        .post(`${tasksUrl(`/${UNKNOWN_ID}`)}/comments`)
        .set(team.member.auth)
        .send({ content: 'Fantasma' });

      expect(res.status).toBe(404);
    });

    it('só o AUTOR edita o comentário', async () => {
      const comment = await commentRepository.create({ taskId: task.id, authorId: team.member.user.id, content: 'Original' });

      const byAuthor = await api.patch(commentsUrl(`/${comment.id}`)).set(team.member.auth).send({ content: 'Editado' });
      expect(byAuthor.status).toBe(200);
      expect(byAuthor.body.content).toBe('Editado');

      // Nem o ADMIN edita o texto de outra pessoa
      const byAdmin = await api.patch(commentsUrl(`/${comment.id}`)).set(team.admin.auth).send({ content: 'Adulterado' });
      expect(byAdmin.status).toBe(403);
    });

    it('o autor apaga o próprio comentário (204)', async () => {
      const comment = await commentRepository.create({ taskId: task.id, authorId: team.member.user.id, content: 'Meu' });

      const res = await api.delete(commentsUrl(`/${comment.id}`)).set(team.member.auth);

      expect(res.status).toBe(204);
      expect(await countRows('comments')).toBe(0);
    });

    it('ADMIN modera: apaga comentário de outra pessoa e a auditoria marca "moderated"', async () => {
      const comment = await commentRepository.create({ taskId: task.id, authorId: team.member.user.id, content: 'Ofensivo' });

      const res = await api.delete(commentsUrl(`/${comment.id}`)).set(team.admin.auth);

      expect(res.status).toBe(204);
      const logs = await getAuditLogs('comment.deleted');
      expect(logs[0]?.metadata).toMatchObject({ moderated: true });
    });

    it('MEMBER NÃO apaga o comentário de outra pessoa (403)', async () => {
      const comment = await commentRepository.create({ taskId: task.id, authorId: team.admin.user.id, content: 'Do admin' });

      const res = await api.delete(commentsUrl(`/${comment.id}`)).set(team.member.auth);

      expect(res.status).toBe(403);
      expect(await countRows('comments')).toBe(1);
    });
  });
});