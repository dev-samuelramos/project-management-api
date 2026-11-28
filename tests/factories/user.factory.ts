import { User } from '../../src/modules/users/entities/User';
import { UserRepository } from '../../src/modules/users/repositories/UserRepository';
import { query } from '../../src/shared/database/query';
import { hashPassword } from '../../src/shared/utils/hashPassword';

const userRepository = new UserRepository();

// Contador para gerar e-mails únicos
let sequence = 0;

export const DEFAULT_PASSWORD = 'senha12345';

export type UserOverrides = Partial<{
  name: string;
  email: string;
  password: string;
  isActive: boolean;
}>;

// Só monta os dados (não grava nada). Útil para o body de POST /auth/register.
export function buildUserData(overrides: UserOverrides = {}) {
  sequence += 1;
  return {
    name: `Usuário ${sequence}`,
    email: `usuario${sequence}@example.com`,
    password: DEFAULT_PASSWORD,
    ...overrides,
  };
}

// Grava o usuário no banco (com a senha hasheada) e devolve também a senha pura,
// para os testes de login.
export async function createUser(overrides: UserOverrides = {}): Promise<{ user: User; password: string }> {
  const data = buildUserData(overrides);

  const user = await userRepository.create({
    name: data.name,
    email: data.email,
    passwordHash: await hashPassword(data.password),
  });

  // O repositório não expõe is_active na criação, então ajustamos por SQL quando preciso
  if (overrides.isActive === false) {
    await query('UPDATE users SET is_active = false WHERE id = $1', [user.id]);
    return { user: { ...user, isActive: false }, password: data.password };
  }

  return { user, password: data.password };
}