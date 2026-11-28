import { Project } from '../../src/modules/projects/entities/Project';
import { NewProject, ProjectRepository } from '../../src/modules/projects/repositories/ProjectRepository';

const projectRepository = new ProjectRepository();

let sequence = 0;

// Cria um projeto direto no banco (sem passar pela API).
// Uso: createProject(org.id, owner.user.id, { status: 'ARCHIVED' })
export function createProject(
  organizationId: string,
  createdBy: string,
  overrides: Partial<Omit<NewProject, 'organizationId' | 'createdBy'>> = {},
): Promise<Project> {
  sequence += 1;

  return projectRepository.create({
    organizationId,
    createdBy,
    name: `Projeto ${sequence}`,
    description: null,
    status: 'ACTIVE',
    startDate: null,
    dueDate: null,
    ...overrides,
  });
}