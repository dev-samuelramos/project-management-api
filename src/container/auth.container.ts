import { AuthController } from '../modules/auth/controllers/AuthController';
import { PasswordProvider } from '../modules/auth/providers/PasswordProvider';
import { TokenProvider } from '../modules/auth/providers/TokenProvider';
import { AuthRepository } from '../modules/auth/repositories/AuthRepository';
import { AuthService } from '../modules/auth/services/AuthService';
import { UserRepository } from '../modules/users/repositories/UserRepository';

// Dependências que este módulo recebe de fora (vindas do users.container)
type AuthDeps = {
  userRepository: UserRepository;
};

export function buildAuthContainer({ userRepository }: AuthDeps) {
  const authRepository = new AuthRepository();
  const passwordProvider = new PasswordProvider();
  const tokenProvider = new TokenProvider();

  // A ordem dos argumentos segue exatamente o construtor do AuthService
  const authService = new AuthService(userRepository, authRepository, passwordProvider, tokenProvider);
  const authController = new AuthController(authService);

  return { authService, authController };
}