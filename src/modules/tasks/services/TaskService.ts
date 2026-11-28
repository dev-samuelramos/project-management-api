import { AppError } from '../../../shared/errors/AppError';
import { ErrorCodes } from '../../../shared/errors/ErrorCodes';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { AuditService } from '../../audit/services/AuditService';
import { Actor } from '../../memberships/entities/Membership';
import { MembershipRepository } from '../../memberships/repositories/MembershipRepository';
import { ProjectRepository } from '../../projects/repositories/ProjectRepository';
import { ALLOWED_TRANSITIONS, Task, TaskFilters, TaskStatus } from '../entities/Task';
import { TaskChanges, TaskRepository } from '../repositories/TaskRepository';
import { CreateTaskInput, UpdateTaskInput } from '../schemas/TaskSchema';


export class TaskService {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly projectRepository: ProjectRepository,
    private readonly membershipRepository: MembershipRepository,
    private readonly auditService: AuditService,
  ) {}


  async list(
    actor: Actor,
    projectId: string,
    filters: TaskFilters,
    pagination: PaginationParams,
  ): Promise<PagedResult<Task>> {
    await this.getProjectOrFail(actor, projectId); // garante que o projeto é desta organização
    return this.taskRepository.list(projectId, filters, pagination);
  }

  get(actor: Actor, projectId: string, taskId: string): Promise<Task> {
    return this.getTaskOrFail(actor, projectId, taskId);
  }


  async create(actor: Actor, projectId: string, data: CreateTaskInput): Promise<Task> {
    const project = await this.getProjectOrFail(actor, projectId);

    // Projeto arquivado é somente leitura
    if (project.status === 'ARCHIVED') {
      throw AppError.conflict('Projetos arquivados não aceitam novas tarefas');
    }

    if (data.assigneeId) await this.assertAssignable(actor.organizationId, data.assigneeId);

    const task = await this.taskRepository.create({
      projectId,
      title: data.title,
      description: data.description ?? null,
      priority: data.priority,
      assigneeId: data.assigneeId ?? null,
      dueDate: data.dueDate ?? null,
      createdBy: actor.userId,
    });

    await this.auditService.log(actor, 'task.created', 'task', task.id, { projectId, title: task.title });
    return task;
  }

  async update(actor: Actor, projectId: string, taskId: string, data: UpdateTaskInput): Promise<Task> {
    const current = await this.getTaskOrFail(actor, projectId, taskId);
    const changes: TaskChanges = { ...data };

    if (data.assigneeId) await this.assertAssignable(actor.organizationId, data.assigneeId);

    // Mudança de status: valida a transição e controla o completed_at
    const statusChanged = data.status !== undefined && data.status !== current.status;
    if (statusChanged) {
      this.assertTransition(current.status, data.status as TaskStatus);

      if (data.status === 'DONE') changes.completedAt = new Date();   // concluiu agora
      else if (current.status === 'DONE') changes.completedAt = null; // reabriu: limpa a conclusão
    }

    const task = await this.taskRepository.update(projectId, taskId, changes);
    if (!task) throw AppError.notFound('Tarefa não encontrada');

    await this.auditService.log(actor, 'task.updated', 'task', task.id, {
      fields: Object.keys(data),
      ...(statusChanged && { statusFrom: current.status, statusTo: task.status }),
    });
    return task;
  }

  async remove(actor: Actor, projectId: string, taskId: string): Promise<void> {
    const task = await this.getTaskOrFail(actor, projectId, taskId);

    // MEMBER só apaga as tarefas que ele mesmo criou (OWNER e ADMIN apagam qualquer uma)
    if (actor.role === 'MEMBER' && task.createdBy !== actor.userId) {
      throw AppError.forbidden('Você só pode apagar tarefas criadas por você');
    }

    await this.taskRepository.delete(projectId, taskId);

    await this.auditService.log(actor, 'task.deleted', 'task', task.id, { projectId, title: task.title });
  }

  // ---------- Auxiliares privados ----------

  private async getProjectOrFail(actor: Actor, projectId: string) {
    const project = await this.projectRepository.findById(actor.organizationId, projectId);
    if (!project) throw AppError.notFound('Projeto não encontrado');
    return project;
  }

  private async getTaskOrFail(actor: Actor, projectId: string, taskId: string): Promise<Task> {
    const task = await this.taskRepository.findById(actor.organizationId, projectId, taskId);
    if (!task) throw AppError.notFound('Tarefa não encontrada');
    return task;
  }

  // O responsável precisa ser membro da organização e não pode ser VIEWER (que só lê)
  private async assertAssignable(organizationId: string, userId: string): Promise<void> {
    const membership = await this.membershipRepository.findByOrgAndUser(organizationId, userId);

    if (!membership) {
      throw AppError.badRequest('Responsável inválido', ErrorCodes.VALIDATION_ERROR, [
        { field: 'body.assigneeId', message: 'O usuário não é membro desta organização' },
      ]);
    }
    if (membership.role === 'VIEWER') {
      throw AppError.badRequest('Responsável inválido', ErrorCodes.VALIDATION_ERROR, [
        { field: 'body.assigneeId', message: 'Usuários com papel VIEWER não podem ser responsáveis' },
      ]);
    }
  }

  private assertTransition(from: TaskStatus, to: TaskStatus): void {
    const allowed = ALLOWED_TRANSITIONS[from];
    if (!allowed.includes(to)) {
      throw AppError.badRequest('Transição de status inválida', ErrorCodes.VALIDATION_ERROR, [
        {
          field: 'body.status',
          message: `De ${from} só é possível ir para: ${allowed.join(', ')}`,
        },
      ]);
    }
  }
}