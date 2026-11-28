import { User } from '../../src/modules/users/entities/User';
import { signAccessToken } from '../../src/shared/utils/generateToken';
import { createUser, UserOverrides } from '../factories/user.factory';

export type TestUser = {
  user: User;
  password: string;
  accessToken: string;
  // Pronto para usar: api.get(url).set(testUser.auth)
  auth: { Authorization: string };
};

// Cria um usuário no banco JÁ "logado": o access token é assinado direto,
// sem passar pelo bcrypt/login (testes mais rápidos).
// Para testar o login de verdade, use createUser() e chame POST /auth/login.
export async function createTestUser(overrides: UserOverrides = {}): Promise<TestUser> {
  const { user, password } = await createUser(overrides);
  const accessToken = signAccessToken({ sub: user.id, email: user.email });

  return { user, password, accessToken, auth: { Authorization: `Bearer ${accessToken}` } };
}