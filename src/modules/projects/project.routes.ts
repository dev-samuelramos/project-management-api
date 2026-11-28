import { RequestHandler, Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { authorize } from '../../shared/middlewares/authorize';
import { validate } from '../../shared/middlewares/validate';
import { ProjectController } from './controllers/ProjectController';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  orgParamsSchema,
  projectParamsSchema,
  updateProjectSchema,
} from './schemas/ProjectSchema';

// Montado em /organizations/:orgId/projects
export function createProjectRoutes(controller: ProjectController, loadMembership: RequestHandler): Router {
  const router = Router({ mergeParams: true }); // enxerga o :orgId do caminho do pai

  // Login + ser membro da organização (preenche req.membership)
  router.use(authenticate, loadMembership);

  // Leitura: qualquer membro, inclusive VIEWER
  router.get('/', validate({ params: orgParamsSchema, query: listProjectsQuerySchema }), controller.list);
  router.get('/:projectId', validate({ params: projectParamsSchema }), controller.get);

  // Escrita: só OWNER e ADMIN gerenciam projetos
  router.post(
    '/',
    authorize('OWNER', 'ADMIN'),
    validate({ params: orgParamsSchema, body: createProjectSchema }),
    controller.create,
  );

  router.patch(
    '/:projectId',
    authorize('OWNER', 'ADMIN'),
    validate({ params: projectParamsSchema, body: updateProjectSchema }),
    controller.update,
  );

  router.delete('/:projectId', authorize('OWNER', 'ADMIN'), validate({ params: projectParamsSchema }), controller.remove);

  return router;
}