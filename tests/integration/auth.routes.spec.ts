import { query } from '../../src/shared/database/query';
import { createUser } from '../factories/user.factory';
import { createTestUser } from '../helpers/createTestUser';
import { API, createTestClient, fieldsOf } from '../helpers/testApp';
import { useTestDatabase } from '../helpers/testDatabase';

const api = createTestClient();
useTestDatabase();

const AUTH = `${API}/auth`;

describe(`POST ${AUTH}/register`, () => {
  const payload = { name: 'Ana Souza', email: 'ana@example.com', password: 'senha12345' };

  it('cadastra o usuário e devolve os tokens, sem expor a senha', async () => {
    const res = await api.post(`${AUTH}/register`).send(payload);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Ana Souza', email: 'ana@example.com' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('password');
    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');
  });

  it('grava a senha como hash bcrypt e o refresh token só como hash SHA-256', async () => {
    const res = await api.post(`${AUTH}/register`).send(payload);

    const users = await query<{ password_hash: string }>('SELECT password_hash FROM users WHERE email = $1', [
      payload.email,
    ]);
    expect(users.rows[0]?.password_hash).not.toBe(payload.password);
    expect(users.rows[0]?.password_hash).toMatch(/^\$2[aby]\$/);

    const tokens = await query<{ token_hash: string }>('SELECT token_hash FROM refresh_tokens');
    expect(tokens.rows).toHaveLength(1);
    expect(tokens.rows[0]?.token_hash).toHaveLength(64);
    expect(tokens.rows[0]?.token_hash).not.toBe(res.body.refreshToken);
  });

  it('normaliza o e-mail para minúsculas', async () => {
    const res = await api.post(`${AUTH}/register`).send({ ...payload, email: 'ANA@Example.COM' });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('ana@example.com');
  });

  it('recusa e-mail já cadastrado (409), mesmo com maiúsculas diferentes', async () => {
    await createUser({ email: 'ana@example.com' });

    const res = await api.post(`${AUTH}/register`).send({ ...payload, email: 'ANA@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('valida os campos (400) e lista cada um com problema', async () => {
    const res = await api.post(`${AUTH}/register`).send({ name: 'A', email: 'nao-e-email', password: 'curta' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(fieldsOf(res)).toEqual(expect.arrayContaining(['body.name', 'body.email', 'body.password']));
  });

  it('recusa senha com mais de 72 caracteres (limite do bcrypt)', async () => {
    const res = await api.post(`${AUTH}/register`).send({ ...payload, password: 'a'.repeat(73) });

    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toContain('body.password');
  });
});

describe(`POST ${AUTH}/login`, () => {
  it('autentica com as credenciais corretas', async () => {
    const { user, password } = await createUser();

    const res = await api.post(`${AUTH}/login`).send({ email: user.email, password });

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');
  });

  it('responde igual para senha errada e e-mail inexistente (não revela quais e-mails existem)', async () => {
    const { user } = await createUser();

    const wrongPassword = await api.post(`${AUTH}/login`).send({ email: user.email, password: 'senha-errada-123' });
    const unknownEmail = await api.post(`${AUTH}/login`).send({ email: 'nao@existe.com', password: 'senha12345' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknownEmail.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });

  it('recusa usuário inativo mesmo com a senha certa', async () => {
    const { user, password } = await createUser({ isActive: false });

    const res = await api.post(`${AUTH}/login`).send({ email: user.email, password });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('valida o corpo da requisição (400)', async () => {
    const res = await api.post(`${AUTH}/login`).send({});

    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toEqual(expect.arrayContaining(['body.email', 'body.password']));
  });
});

describe(`POST ${AUTH}/refresh`, () => {
  // Faz login pela API e devolve o refresh token
  async function loginAndGetRefreshToken(): Promise<{ refreshToken: string; email: string; password: string }> {
    const { user, password } = await createUser();
    const res = await api.post(`${AUTH}/login`).send({ email: user.email, password });
    return { refreshToken: res.body.refreshToken, email: user.email, password };
  }

  it('troca o refresh token por um par novo (rotação)', async () => {
    const { refreshToken } = await loginAndGetRefreshToken();

    const res = await api.post(`${AUTH}/refresh`).send({ refreshToken });

    expect(res.status).toBe(200);
    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');
    expect(res.body.refreshToken).not.toBe(refreshToken);
  });

  it('o access token novo funciona nas rotas protegidas', async () => {
    const { refreshToken } = await loginAndGetRefreshToken();
    const refreshed = await api.post(`${AUTH}/refresh`).send({ refreshToken });

    const res = await api.get(`${API}/users/me`).set('Authorization', `Bearer ${refreshed.body.accessToken}`);

    expect(res.status).toBe(200);
  });

  it('detecta REUSO do token antigo e derruba a família inteira', async () => {
    const { refreshToken: oldToken } = await loginAndGetRefreshToken();

    // 1ª vez: legítima; devolve um token novo
    const first = await api.post(`${AUTH}/refresh`).send({ refreshToken: oldToken });
    expect(first.status).toBe(200);

    // 2ª vez com o MESMO token antigo: possível roubo
    const reuse = await api.post(`${AUTH}/refresh`).send({ refreshToken: oldToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('TOKEN_INVALID');

    // O token novo (legítimo) também foi revogado junto: é preciso logar de novo
    const newToken = await api.post(`${AUTH}/refresh`).send({ refreshToken: first.body.refreshToken });
    expect(newToken.status).toBe(401);
  });

  it('recusa um texto qualquer como refresh token', async () => {
    const res = await api.post(`${AUTH}/refresh`).send({ refreshToken: 'isto-nao-e-um-jwt' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  it('recusa um access token usado no lugar do refresh token (segredos diferentes)', async () => {
    const { accessToken } = await createTestUser();

    const res = await api.post(`${AUTH}/refresh`).send({ refreshToken: accessToken });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  it('exige o campo refreshToken (400)', async () => {
    const res = await api.post(`${AUTH}/refresh`).send({});

    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toContain('body.refreshToken');
  });
});

describe(`POST ${AUTH}/logout`, () => {
  it('invalida o refresh token (204) e ele não renova mais', async () => {
    const { user, password } = await createUser();
    const login = await api.post(`${AUTH}/login`).send({ email: user.email, password });
    const { refreshToken } = login.body;

    const logout = await api.post(`${AUTH}/logout`).send({ refreshToken });
    expect(logout.status).toBe(204);

    const refresh = await api.post(`${AUTH}/refresh`).send({ refreshToken });
    expect(refresh.status).toBe(401);
  });

  it('é idempotente: token inválido também responde 204', async () => {
    const res = await api.post(`${AUTH}/logout`).send({ refreshToken: 'lixo' });

    expect(res.status).toBe(204);
  });
});

describe(`POST ${AUTH}/logout-all`, () => {
  it('exige autenticação (401)', async () => {
    const res = await api.post(`${AUTH}/logout-all`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_MISSING');
  });

  it('revoga os tokens de TODOS os dispositivos do usuário', async () => {
    const { user, password, auth } = await createTestUser();

    // Dois logins = dois dispositivos
    const deviceA = await api.post(`${AUTH}/login`).send({ email: user.email, password });
    const deviceB = await api.post(`${AUTH}/login`).send({ email: user.email, password });

    const res = await api.post(`${AUTH}/logout-all`).set(auth);
    expect(res.status).toBe(204);

    const refreshA = await api.post(`${AUTH}/refresh`).send({ refreshToken: deviceA.body.refreshToken });
    const refreshB = await api.post(`${AUTH}/refresh`).send({ refreshToken: deviceB.body.refreshToken });
    expect(refreshA.status).toBe(401);
    expect(refreshB.status).toBe(401);
  });
});