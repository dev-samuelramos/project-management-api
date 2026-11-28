import { buildAuthContainer } from './auth.container';
import { buildOrganizationsContainer } from './organizations.container';
import { buildProjectsContainer } from './projects.container';
import { buildTasksContainer } from './tasks.container';
import { buildUsersContainer } from './users.container';

// "Composition root": o ÚNICO lugar que conhece todas as peças e as conecta.
// É uma função (e não um objeto global) para os testes poderem montar um container novo.
export function buildContainer() {
  const users = buildUsersContainer();

  const auth = buildAuthContainer({ userRepository: users.userRepository });

  const organizations = buildOrganizationsContainer({ userRepository: users.userRepository });

  const projects = buildProjectsContainer({ auditService: organizations.auditService });

  const tasks = buildTasksContainer({
    projectRepository: projects.projectRepository,
    membershipRepository: organizations.membershipRepository,
    auditService: organizations.auditService,
  });

  return { users, auth, organizations, projects, tasks };
}

// Tipo do container, usado por routes/index.ts e app.ts
export type Container = ReturnType<typeof buildContainer>;