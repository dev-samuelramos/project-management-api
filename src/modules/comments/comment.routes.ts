import { RequestHandler, Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { authorize } from '../../shared/middlewares/authorize';
import { validate } from '../../shared/middlewares/validate';
import { CommentController } from './controllers/CommentController';
import {
  commentParamsSchema,
  createCommentSchema,
  listCommentsQuerySchema,
  taskParamsSchema,
  updateCommentSchema,
} from './schemas/CommentSchema';

// Montado em /organizations/:orgId/projects/:projectId/tasks/:taskId/comments
export function createCommentRoutes(controller: CommentController, loadMembership: RequestHandler): Router {
  const router = Router({ mergeParams: true }); // enxerga orgId, projectId e taskId do caminho do pai

  router.use(authenticate, loadMembership);

  // Leitura: qualquer membro
  router.get('/', validate({ params: taskParamsSchema, query: listCommentsQuerySchema }), controller.list);

  // Escrita: VIEWER não comenta. As regras de "autor" ficam no service.
  router.post(
    '/',
    authorize('OWNER', 'ADMIN', 'MEMBER'),
    validate({ params: taskParamsSchema, body: createCommentSchema }),
    controller.create,
  );

  router.patch(
    '/:commentId',
    authorize('OWNER', 'ADMIN', 'MEMBER'),
    validate({ params: commentParamsSchema, body: updateCommentSchema }),
    controller.update,
  );

  router.delete(
    '/:commentId',
    authorize('OWNER', 'ADMIN', 'MEMBER'),
    validate({ params: commentParamsSchema }),
    controller.remove,
  );

  return router;
}