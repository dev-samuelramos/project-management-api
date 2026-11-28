import { AppError } from '../../../shared/errors/AppError';
import { ErrorCodes } from '../../../shared/errors/ErrorCodes';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { AuditService } from '../../audit/services/AuditService';
import { Actor } from '../../memberships/entities/Membership';
import { Project, ProjectFilters } from '../entities/Project';
import { ProjectRepository } from '../repositories/ProjectRepository';
import { CreateProjectInput, UpdateProjectInput } from '../schemas/ProjectSchema';

export class ProjectService {
  constructor(
    private readonly projectRepository: ProjectRepository,
    private readonly auditService: AuditService,
  ) {}

  list(actor: Actor, filters: ProjectFilters, pagination: PaginationParams): Promise<PagedResult<Project>> {
    return this.projectRepository.list(actor.organizationId, filters, pagination);
  }

  get(actor: Actor, projectId: string): Promise<Project> {
    return this.getOrFail(actor.organizationId, projectId);
  }

  async create(actor: Actor, data: CreateProjectInput): Promise<Project> {
    const startDate = data.startDate ?? null;
    const dueDate = data.dueDate ?? null;

    this.assertDates(startDate, dueDate);
    await this.assertNameAvailable(actor.organizationId, data.name);

    const project = await this.projectRepository.create({
      organizationId: actor.organizationId,
      name: data.name,
      description: data.description ?? null,
      status: data.status ?? 'ACTIVE',
      startDate,
      dueDate,
      createdBy: actor.userId,
    });

    await this.auditService.log(actor, 'project.created', 'project', project.id, { name: project.name });
    return project;
  }

  async update(actor: Actor, projectId: string, data: UpdateProjectInput): Promise<Project> {
    const current = await this.getOrFail(actor.organizationId, projectId);

    // Só confere nome duplicado se o nome realmente mudou
    if (data.name !== undefined && data.name !== current.name) {
      await this.assertNameAvailable(actor.organizationId, data.name, current.id);
    }

    // Confere as datas já "mescladas": o cliente pode ter mandado só uma delas
    this.assertDates(
      data.startDate !== undefined ? data.startDate : current.startDate,
      data.dueDate !== undefined ? data.dueDate : current.dueDate,
    );

    const project = await this.projectRepository.update(actor.organizationId, projectId, data);
    if (!project) throw AppError.notFound('Projeto não encontrado');

    await this.auditService.log(actor, 'project.updated', 'project', project.id, {
      fields: Object.keys(data), // quais campos foram alterados
    });
    return project;
  }

  async remove(actor: Actor, projectId: string): Promise<void> {
    const project = await this.getOrFail(actor.organizationId, projectId);

    await this.projectRepository.delete(actor.organizationId, projectId);

    await this.auditService.log(actor, 'project.deleted', 'project', project.id, { name: project.name });
  }

  // ---------- Auxiliares privados ----------

  private async getOrFail(organizationId: string, projectId: string): Promise<Project> {
    const project = await this.projectRepository.findById(organizationId, projectId);
    if (!project) throw AppError.notFound('Projeto não encontrado');
    return project;
  }

  // O banco também tem UNIQUE(organization_id, name); esta checagem só dá uma mensagem melhor
  private async assertNameAvailable(organizationId: string, name: string, ignoreId?: string): Promise<void> {
    const existing = await this.projectRepository.findByName(organizationId, name);
    if (existing && existing.id !== ignoreId) {
      throw AppError.conflict('Já existe um projeto com este nome na organização');
    }
  }

  // Datas em AAAA-MM-DD podem ser comparadas como texto
  private assertDates(startDate: string | null, dueDate: string | null): void {
    if (startDate && dueDate && dueDate < startDate) {
      throw AppError.badRequest('Datas inválidas', ErrorCodes.VALIDATION_ERROR, [
        { field: 'body.dueDate', message: 'A data de entrega não pode ser anterior à data de início' },
      ]);
    }
  }
}