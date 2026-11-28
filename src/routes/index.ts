import { Router } from 'express';
import type { Container } from '../container';
import { createAuthRoutes } from '../modules/auth/auth.routes';
import { createCommentRoutes } from '../modules/comments/comment.routes';
import { createMembershipRoutes } from '../modules/memberships/membership.routes';
import { createOrganizationRoutes } from '../modules/organizations/organization.routes';
import { createProjectRoutes } from '../modules/projects/project.routes';
import { createTaskRoutes } from '../modules/tasks/task.routes';
import { createUserRoutes } from '../modules/users/user.routes';

// Reúne todos os routers da API. O app.ts monta este conjunto em /api/v1.
export function createRoutes(container: Container): Router {
  const router = Router();
  const { loadMembership } = container.organizations;

  // ---------- Públicas / do próprio usuário ----------
  router.use('/auth', createAuthRoutes(container.auth.authController));
  router.use('/users', createUserRoutes(container.users.userController));

  // ---------- Aninhadas em /organizations/:orgId ----------
  // ORDEM IMPORTA: do caminho mais específico para o mais genérico.
  // Cada router roda authenticate + loadMembership ao entrar; se o genérico viesse
  // primeiro, ele consultaria o banco para as requisições que são de outro router.
  router.use(
    '/organizations/:orgId/projects/:projectId/tasks/:taskId/comments',
    createCommentRoutes(container.tasks.commentController, loadMembership),
  );

  router.use(
    '/organizations/:orgId/projects/:projectId/tasks',
    createTaskRoutes(container.tasks.taskController, loadMembership),
  );

  router.use(
    '/organizations/:orgId/projects',
    createProjectRoutes(container.projects.projectController, loadMembership),
  );

  router.use(
    '/organizations/:orgId/members',
    createMembershipRoutes(container.organizations.membershipController, loadMembership),
  );

  // O mais genérico por último: POST/GET /organizations e /organizations/:orgId
  router.use(
    '/organizations',
    createOrganizationRoutes(container.organizations.organizationController, loadMembership),
  );

  return router;
}