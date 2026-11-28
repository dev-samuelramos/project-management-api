import bcrypt from 'bcrypt';
import { env } from '../../config/env';

// Custo do bcrypt: cada +1 dobra o tempo. 12 é um bom padrão em produção.
// Nos testes usamos 4 para a suíte não ficar lenta.
const SALT_ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;


// Atenção: o bcrypt só considera os primeiros 72 bytes da senha.
// Por isso o schema Zod de senha deve ter .max(72).
export function hashPassword(plain: string): Promise<string> {
    return bcrypt.hash(plain, SALT_ROUNDS);
}