import { RequestHandler, Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { authorize } from '../../shared/middlewares/authorize';
import { validate } from '../../shared/middlewares/validate';
import { TaskController } from './controllers/TaskController';
import {
  createTaskSchema,
  listTasksQuerySchema,
  projectParamsSchema,
  taskParamsSchema,
  updateTaskSchema,
} from './schemas/TaskSchema';

// Montado em /organizations/:orgId/projects/:projectId/tasks
export function createTaskRoutes(controller: TaskController, loadMembership: RequestHandler): Router {
  const router = Router({ mergeParams: true }); // enxerga :orgId e :projectId do caminho do pai

  router.use(authenticate, loadMembership);

  // Leitura: qualquer membro
  router.get('/', validate({ params: projectParamsSchema, query: listTasksQuerySchema }), controller.list);
  router.get('/:taskId', validate({ params: taskParamsSchema }), controller.get);

  // Escrita: OWNER, ADMIN e MEMBER (VIEWER só lê)
  router.post(
    '/',
    authorize('OWNER', 'ADMIN', 'MEMBER'),
    validate({ params: projectParamsSchema, body: createTaskSchema }),
    controller.create,
  );

  router.patch(
    '/:taskId',
    authorize('OWNER', 'ADMIN', 'MEMBER'),
    validate({ params: taskParamsSchema, body: updateTaskSchema }),
    controller.update,
  );

  // MEMBER passa aqui, mas o service só deixa apagar tarefas que ele criou
  router.delete(
    '/:taskId',
    authorize('OWNER', 'ADMIN', 'MEMBER'),
    validate({ params: taskParamsSchema }),
    controller.remove,
  );

  return router;
}