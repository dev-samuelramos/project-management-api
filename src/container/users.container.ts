import { UserController } from '../modules/users/controllers/UserController';
import { UserRepository } from '../modules/users/repositories/UserRepository';
import { UserService } from '../modules/users/services/UserService';

// Monta o módulo de usuários. O UserRepository é devolvido porque outros módulos
// (auth e memberships) também precisam dele.
export function buildUsersContainer() {
  const userRepository = new UserRepository();
  const userService = new UserService(userRepository);
  const userController = new UserController(userService);

  return { userRepository, userService, userController };
}