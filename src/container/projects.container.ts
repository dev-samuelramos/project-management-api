import { AuditService } from '../modules/audit/services/AuditService';
import { ProjectController } from '../modules/projects/controllers/ProjectController';
import { ProjectRepository } from '../modules/projects/repositories/ProjectRepository';
import { ProjectService } from '../modules/projects/services/ProjectService';

type ProjectsDeps = {
  auditService: AuditService;
};

export function buildProjectsContainer({ auditService }: ProjectsDeps) {
  const projectRepository = new ProjectRepository();
  const projectService = new ProjectService(projectRepository, auditService);
  const projectController = new ProjectController(projectService);

  // O repositório é devolvido porque o módulo de tarefas também consulta projetos
  return { projectRepository, projectController };
}