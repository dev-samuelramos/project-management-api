import { RequestHandler, Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { authorize } from '../../shared/middlewares/authorize';
import { validate } from '../../shared/middlewares/validate';
import { MembershipController } from './controllers/MembershipController';
import {
  addMemberSchema,
  listMembersQuerySchema,
  memberParamsSchema,
  orgParamsSchema,
  updateMemberRoleSchema,
} from './schemas/MembershipSchema';

// Montado em /organizations/:orgId/members
// mergeParams: true faz o router enxergar o :orgId definido no caminho do pai.
export function createMembershipRoutes(
  controller: MembershipController,
  loadMembership: RequestHandler,
): Router {
  const router = Router({ mergeParams: true });

  // Toda rota daqui exige login E ser membro da organização
  router.use(authenticate, loadMembership);

  router.get('/', validate({ params: orgParamsSchema, query: listMembersQuerySchema }), controller.list);

  router.post(
    '/',
    authorize('OWNER', 'ADMIN'),
    validate({ params: orgParamsSchema, body: addMemberSchema }),
    controller.add,
  );

  router.patch(
    '/:userId',
    authorize('OWNER', 'ADMIN'),
    validate({ params: memberParamsSchema, body: updateMemberRoleSchema }),
    controller.updateRole,
  );

  // Sem authorize: qualquer membro pode sair. As regras de quem remove quem ficam no service.
  router.delete('/:userId', validate({ params: memberParamsSchema }), controller.remove);

  return router;
}