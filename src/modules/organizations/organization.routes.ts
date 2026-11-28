import { RequestHandler, Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { authorize } from '../../shared/middlewares/authorize';
import { validate } from '../../shared/middlewares/validate';
import { OrganizationController } from './controllers/OrganizationController';
import {
  createOrganizationSchema,
  listOrganizationsQuerySchema,
  orgParamsSchema,
  updateOrganizationSchema,
} from './schemas/OrganizationSchema';



// Montado em /organizations
export function createOrganizationRoutes(
  controller: OrganizationController,
  loadMembership: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate);

  // Ainda não existe organização: não há papel para checar
  router.post('/', validate({ body: createOrganizationSchema }), controller.create);
  router.get('/', validate({ query: listOrganizationsQuerySchema }), controller.list);

  // A partir daqui: valida o :orgId, carrega o papel do usuário e só então confere a permissão
  router.get('/:orgId', validate({ params: orgParamsSchema }), loadMembership, controller.get);

  router.patch(
    '/:orgId',
    validate({ params: orgParamsSchema, body: updateOrganizationSchema }),
    loadMembership,
    authorize('OWNER', 'ADMIN'),
    controller.update,
  );

  router.delete(
    '/:orgId',
    validate({ params: orgParamsSchema }),
    loadMembership,
    authorize('OWNER'), // só o dono apaga a organização
    controller.remove,
  );

  return router;
}