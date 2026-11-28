import { AuditService } from '../../../../src/modules/audit/services/AuditService';
import { MembershipRepository } from '../../../../src/modules/memberships/repositories/MembershipRepository';
import { ProjectRepository } from '../../../../src/modules/projects/repositories/ProjectRepository';
import { TaskStatus } from '../../../../src/modules/tasks/entities/Task';
import { TaskRepository } from '../../../../src/modules/tasks/repositories/TaskRepository';
import type { CreateTaskInput } from '../../../../src/modules/tasks/schemas/TaskSchema';
import { TaskService } from '../../../../src/modules/tasks/services/TaskService';
import { ErrorCodes } from '../../../../src/shared/errors/ErrorCodes';
import { createMock, IDS, makeActor, makeMembership, makeProject, makeTask, MockOf } from '../../../helpers/mocks';

describe('TaskService', () => {
  let taskRepository: MockOf<TaskRepository>;
  let projectRepository: MockOf<ProjectRepository>;
  let membershipRepository: MockOf<MembershipRepository>;
  let auditService: MockOf<AuditService>;
  let service: TaskService;

  const actor = makeActor({ role: 'ADMIN' });

  beforeEach(() => {
    taskRepository = createMock<TaskRepository>(['findById', 'list', 'create', 'update', 'delete']);
    projectRepository = createMock<ProjectRepository>(['findById', 'findByName', 'list', 'create', 'update', 'delete']);
    membershipRepository = createMock<MembershipRepository>([
      'findByOrgAndUser',
      'listByOrganization',
      'create',
      'updateRole',
      'delete',
    ]);
    auditService = createMock<AuditService>(['record', 'log', 'list']);
    auditService.log.mockResolvedValue(undefined);

    service = new TaskService(
      taskRepository as unknown as TaskRepository,
      projectRepository as unknown as ProjectRepository,
      membershipRepository as unknown as MembershipRepository,
      auditService as unknown as AuditService,
    );
  });

  // -------------------------------------------------------------------- list
  describe('list', () => {
    const filters = { sortBy: 'createdAt', order: 'desc' } as const;
    const pagination = { page: 1, limit: 20, offset: 0 };

    it('lista as tarefas depois de confirmar que o projeto é da organização', async () => {
      projectRepository.findById.mockResolvedValue(makeProject());
      taskRepository.list.mockResolvedValue({ items: [makeTask()], total: 1 });

      const result = await service.list(actor, IDS.project, filters, pagination);

      expect(projectRepository.findById).toHaveBeenCalledWith(IDS.org, IDS.project);
      expect(taskRepository.list).toHaveBeenCalledWith(IDS.project, filters, pagination);
      expect(result.total).toBe(1);
    });

    it('lança 404 e não consulta tarefas se o projeto não é da organização', async () => {
      projectRepository.findById.mockResolvedValue(null);

      await expect(service.list(actor, IDS.project, filters, pagination)).rejects.toMatchObject({
        statusCode: 404,
      });
      expect(taskRepository.list).not.toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------------- get
  describe('get', () => {
    it('devolve a tarefa', async () => {
      taskRepository.findById.mockResolvedValue(makeTask());

      await expect(service.get(actor, IDS.project, IDS.task)).resolves.toMatchObject({ id: IDS.task });
      expect(taskRepository.findById).toHaveBeenCalledWith(IDS.org, IDS.project, IDS.task);
    });

    it('lança 404 quando não encontra', async () => {
      taskRepository.findById.mockResolvedValue(null);

      await expect(service.get(actor, IDS.project, IDS.task)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  // ------------------------------------------------------------------ create
  describe('create', () => {
    const input: CreateTaskInput = { title: 'Nova tarefa', priority: 'MEDIUM' };

    it('cria a tarefa, registra o autor e audita', async () => {
      const task = makeTask({ title: 'Nova tarefa' });
      projectRepository.findById.mockResolvedValue(makeProject());
      taskRepository.create.mockResolvedValue(task);

      const result = await service.create(actor, IDS.project, input);

      expect(taskRepository.create).toHaveBeenCalledWith({
        projectId: IDS.project,
        title: 'Nova tarefa',
        description: null,
        priority: 'MEDIUM',
        assigneeId: null,
        dueDate: null,
        createdBy: IDS.user,
      });
      expect(result).toBe(task);
      expect(auditService.log).toHaveBeenCalledWith(actor, 'task.created', 'task', task.id, {
        projectId: IDS.project,
        title: task.title,
      });
    });

    it('lança 404 se o projeto não existe', async () => {
      projectRepository.findById.mockResolvedValue(null);

      await expect(service.create(actor, IDS.project, input)).rejects.toMatchObject({ statusCode: 404 });
      expect(taskRepository.create).not.toHaveBeenCalled();
    });

    it('recusa criar tarefa em projeto arquivado (409)', async () => {
      projectRepository.findById.mockResolvedValue(makeProject({ status: 'ARCHIVED' }));

      await expect(service.create(actor, IDS.project, input)).rejects.toMatchObject({ statusCode: 409 });
      expect(taskRepository.create).not.toHaveBeenCalled();
    });

    it('aceita responsável que é membro da organização', async () => {
      projectRepository.findById.mockResolvedValue(makeProject());
      membershipRepository.findByOrgAndUser.mockResolvedValue(makeMembership({ role: 'MEMBER' }));
      taskRepository.create.mockResolvedValue(makeTask({ assigneeId: IDS.otherUser }));

      await service.create(actor, IDS.project, { ...input, assigneeId: IDS.otherUser });

      expect(membershipRepository.findByOrgAndUser).toHaveBeenCalledWith(IDS.org, IDS.otherUser);
      expect(taskRepository.create).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: IDS.otherUser }));
    });

    it('recusa responsável que não é membro da organização (400)', async () => {
      projectRepository.findById.mockResolvedValue(makeProject());
      membershipRepository.findByOrgAndUser.mockResolvedValue(null);

      await expect(
        service.create(actor, IDS.project, { ...input, assigneeId: IDS.otherUser }),
      ).rejects.toMatchObject({
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        details: [{ field: 'body.assigneeId' }],
      });
      expect(taskRepository.create).not.toHaveBeenCalled();
    });

    it('recusa responsável com papel VIEWER (400)', async () => {
      projectRepository.findById.mockResolvedValue(makeProject());
      membershipRepository.findByOrgAndUser.mockResolvedValue(makeMembership({ role: 'VIEWER' }));

      await expect(
        service.create(actor, IDS.project, { ...input, assigneeId: IDS.otherUser }),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(taskRepository.create).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------------ update
  describe('update', () => {
    it('lança 404 quando a tarefa não existe', async () => {
      taskRepository.findById.mockResolvedValue(null);

      await expect(service.update(actor, IDS.project, IDS.task, { title: 'Novo título' })).rejects.toMatchObject({
        statusCode: 404,
      });
      expect(taskRepository.update).not.toHaveBeenCalled();
    });

    it('atualiza campos comuns sem mexer no completedAt', async () => {
      taskRepository.findById.mockResolvedValue(makeTask());
      taskRepository.update.mockResolvedValue(makeTask({ title: 'Novo título' }));

      await service.update(actor, IDS.project, IDS.task, { title: 'Novo título', priority: 'HIGH' });

      expect(taskRepository.update).toHaveBeenCalledWith(IDS.project, IDS.task, {
        title: 'Novo título',
        priority: 'HIGH',
      });
    });

    it('não valida transição quando o status enviado é igual ao atual', async () => {
      taskRepository.findById.mockResolvedValue(makeTask({ status: 'TODO' }));
      taskRepository.update.mockResolvedValue(makeTask());

      await expect(service.update(actor, IDS.project, IDS.task, { status: 'TODO' })).resolves.toBeDefined();
      expect(taskRepository.update).toHaveBeenCalledWith(IDS.project, IDS.task, { status: 'TODO' });
    });

    // ---------- Máquina de estados ----------
    it.each<[TaskStatus, TaskStatus]>([
      ['TODO', 'IN_PROGRESS'],
      ['IN_PROGRESS', 'IN_REVIEW'],
      ['IN_REVIEW', 'DONE'],
      ['DONE', 'IN_PROGRESS'],
      ['CANCELED', 'TODO'],
    ])('permite a transição %s → %s', async (from, to) => {
      taskRepository.findById.mockResolvedValue(makeTask({ status: from }));
      taskRepository.update.mockResolvedValue(makeTask({ status: to }));

      await expect(service.update(actor, IDS.project, IDS.task, { status: to })).resolves.toBeDefined();
      expect(taskRepository.update).toHaveBeenCalledTimes(1);
    });

    it.each<[TaskStatus, TaskStatus]>([
      ['TODO', 'DONE'],
      ['TODO', 'IN_REVIEW'],
      ['DONE', 'TODO'],
      ['DONE', 'CANCELED'],
      ['CANCELED', 'DONE'],
    ])('recusa a transição %s → %s (400)', async (from, to) => {
      taskRepository.findById.mockResolvedValue(makeTask({ status: from }));

      await expect(service.update(actor, IDS.project, IDS.task, { status: to })).rejects.toMatchObject({
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        details: [{ field: 'body.status' }],
      });
      expect(taskRepository.update).not.toHaveBeenCalled();
    });

    // ---------- completedAt ----------
    it('preenche completedAt ao concluir a tarefa e audita a mudança de status', async () => {
      const updated = makeTask({ status: 'DONE', completedAt: new Date() });
      taskRepository.findById.mockResolvedValue(makeTask({ status: 'IN_PROGRESS' }));
      taskRepository.update.mockResolvedValue(updated);

      await service.update(actor, IDS.project, IDS.task, { status: 'DONE' });

      expect(taskRepository.update).toHaveBeenCalledWith(
        IDS.project,
        IDS.task,
        expect.objectContaining({ status: 'DONE', completedAt: expect.any(Date) }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        actor,
        'task.updated',
        'task',
        updated.id,
        expect.objectContaining({ statusFrom: 'IN_PROGRESS', statusTo: 'DONE' }),
      );
    });

    it('limpa completedAt ao reabrir uma tarefa concluída', async () => {
      taskRepository.findById.mockResolvedValue(makeTask({ status: 'DONE', completedAt: new Date() }));
      taskRepository.update.mockResolvedValue(makeTask({ status: 'IN_PROGRESS' }));

      await service.update(actor, IDS.project, IDS.task, { status: 'IN_PROGRESS' });

      expect(taskRepository.update).toHaveBeenCalledWith(
        IDS.project,
        IDS.task,
        expect.objectContaining({ status: 'IN_PROGRESS', completedAt: null }),
      );
    });

    // ---------- Responsável ----------
    it('valida o novo responsável ao reatribuir', async () => {
      taskRepository.findById.mockResolvedValue(makeTask());
      membershipRepository.findByOrgAndUser.mockResolvedValue(null);

      await expect(
        service.update(actor, IDS.project, IDS.task, { assigneeId: IDS.otherUser }),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(taskRepository.update).not.toHaveBeenCalled();
    });

    it('permite remover o responsável com null sem consultar membros', async () => {
      taskRepository.findById.mockResolvedValue(makeTask({ assigneeId: IDS.otherUser }));
      taskRepository.update.mockResolvedValue(makeTask({ assigneeId: null }));

      await service.update(actor, IDS.project, IDS.task, { assigneeId: null });

      expect(membershipRepository.findByOrgAndUser).not.toHaveBeenCalled();
      expect(taskRepository.update).toHaveBeenCalledWith(IDS.project, IDS.task, { assigneeId: null });
    });
  });

  // ------------------------------------------------------------------ remove
  describe('remove', () => {
    it('lança 404 quando a tarefa não existe', async () => {
      taskRepository.findById.mockResolvedValue(null);

      await expect(service.remove(actor, IDS.project, IDS.task)).rejects.toMatchObject({ statusCode: 404 });
      expect(taskRepository.delete).not.toHaveBeenCalled();
    });

    it('ADMIN apaga tarefa criada por outra pessoa', async () => {
      const task = makeTask({ createdBy: IDS.otherUser });
      taskRepository.findById.mockResolvedValue(task);
      taskRepository.delete.mockResolvedValue(true);

      await service.remove(makeActor({ role: 'ADMIN' }), IDS.project, IDS.task);

      expect(taskRepository.delete).toHaveBeenCalledWith(IDS.project, IDS.task);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'ADMIN' }),
        'task.deleted',
        'task',
        task.id,
        { projectId: IDS.project, title: task.title },
      );
    });

    it('MEMBER apaga a tarefa que ele mesmo criou', async () => {
      taskRepository.findById.mockResolvedValue(makeTask({ createdBy: IDS.user }));
      taskRepository.delete.mockResolvedValue(true);

      await service.remove(makeActor({ role: 'MEMBER', userId: IDS.user }), IDS.project, IDS.task);

      expect(taskRepository.delete).toHaveBeenCalledTimes(1);
    });

    it('MEMBER NÃO apaga tarefa criada por outra pessoa (403)', async () => {
      taskRepository.findById.mockResolvedValue(makeTask({ createdBy: IDS.otherUser }));

      await expect(
        service.remove(makeActor({ role: 'MEMBER', userId: IDS.user }), IDS.project, IDS.task),
      ).rejects.toMatchObject({ statusCode: 403, code: ErrorCodes.FORBIDDEN });
      expect(taskRepository.delete).not.toHaveBeenCalled();
    });
  });
});