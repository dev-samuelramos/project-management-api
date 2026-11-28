import { Router } from 'express';
import { authenticate } from '../../shared/middlewares/authenticate';
import { authRateLimiter } from '../../shared/middlewares/rateLimiter';
import { validate } from '../../shared/middlewares/validate';
import { AuthController } from './controllers/AuthController';
import { loginSchema, refreshSchema, registerSchema } from './schemas/AuthSchema';

// Montado em /auth
export function createAuthRoutes(controller: AuthController): Router {
  const router = Router();

  // Rate limit mais rígido em registro e login (proteção contra força bruta)
  router.post('/register', authRateLimiter, validate({ body: registerSchema }), controller.register);
  router.post('/login', authRateLimiter, validate({ body: loginSchema }), controller.login);

  router.post('/refresh', validate({ body: refreshSchema }), controller.refresh);
  router.post('/logout', validate({ body: refreshSchema }), controller.logout);
  router.post('/logout-all', authenticate, controller.logoutAll);

  return router;
}