import { Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { validate } from '../../shared/middlewares/validate';
import { UserController } from './controllers/UserController';
import { updateMeSchema } from './schemas/UserSchema';


// Montado em /users
export function createUserRoutes(controller: UserController): Router {
    const router = Router();

    router.use(authenticate);  // todas as rotas de usuário exigem login

    router.get('/me', controller.me);
    router.patch('/me', validate({ body: updateMeSchema }), controller.updateMe);

    return router;
}