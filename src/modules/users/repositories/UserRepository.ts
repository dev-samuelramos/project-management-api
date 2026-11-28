import { queryOne, Queryable } from '../../../shared/database/query';
import { User } from '../entities/User';


// Alias em camelCase: as linhas já saem no formato da entidade User
const COLUMNS = `id, name, email,
  password_hash AS "passwordHash",
  is_active     AS "isActive",
  created_at    AS "createdAt",
  updated_at    AS "updatedAt"`;


  export type NewUser = { name: string; email: string; passwordHash: string };

export class UserRepository {
  findById(id: string, executor?: Queryable): Promise<User | null> {
    return queryOne<User>(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id], executor);
  }

  // Compara em minúsculas: usa o índice único users_email_key (lower(email))
  findByEmail(email: string, executor?: Queryable): Promise<User | null> {
    return queryOne<User>(`SELECT ${COLUMNS} FROM users WHERE lower(email) = lower($1)`, [email], executor);
  }

  async create(data: NewUser, executor?: Queryable): Promise<User> {
    const user = await queryOne<User>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING ${COLUMNS}`,
      [data.name, data.email, data.passwordHash],
      executor,
    );
    return user as User; // o RETURNING sempre devolve a linha criada
  }

  update(id: string, data: { name: string }, executor?: Queryable): Promise<User | null> {
    return queryOne<User>(
      `UPDATE users SET name = $2 WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, data.name],
      executor,
    );
  }
}