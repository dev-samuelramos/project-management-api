import jwt from 'jsonwebtoken';
import { env } from '../../src/config/env';
import { query } from '../../src/shared/database/query';
import { createTestUser } from '../helpers/createTestUser';
import { API, createTestClient, fieldsOf } from '../helpers/testApp';
import { useTestDatabase } from '../helpers/testDatabase';

const api = createTestClient();
useTestDatabase();

const ME = `${API}/users/me`;

describe(`GET ${ME}`, () => {
  it('devolve o perfil do usuário autenticado, sem a senha', async () => {
    const { user, auth } = await createTestUser();

    const res = await api.get(ME).set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: user.id, name: user.name, email: user.email });
    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('401 sem o header Authorization', async () => {
    const res = await api.get(ME);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_MISSING');
  });

  it('401 quando o formato não é "Bearer <token>"', async () => {
    const { accessToken } = await createTestUser();

    const res = await api.get(ME).set('Authorization', `Token ${accessToken}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  it('401 com token inválido', async () => {
    const res = await api.get(ME).set('Authorization', 'Bearer isto.nao.e.um.jwt');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  it('401 com token expirado', async () => {
    const { user } = await createTestUser();
    const expired = jwt.sign(
      { sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) - 60 }, // venceu há 1 minuto
      env.JWT_ACCESS_SECRET,
    );

    const res = await api.get(ME).set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('401 com token assinado por outro segredo (forjado)', async () => {
    const { user } = await createTestUser();
    const forged = jwt.sign({ sub: user.id, email: user.email }, 'x'.repeat(40), { expiresIn: '15m' });

    const res = await api.get(ME).set('Authorization', `Bearer ${forged}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  it('404 quando o usuário do token deixou de existir', async () => {
    const { user, auth } = await createTestUser();
    await query('DELETE FROM users WHERE id = $1', [user.id]);

    const res = await api.get(ME).set(auth);

    expect(res.status).toBe(404);
  });
});

describe(`PATCH ${ME}`, () => {
  it('atualiza o nome (com trim) e persiste a alteração', async () => {
    const { auth } = await createTestUser();

    const res = await api.patch(ME).set(auth).send({ name: '  Novo Nome  ' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Novo Nome');

    const check = await api.get(ME).set(auth);
    expect(check.body.name).toBe('Novo Nome');
  });

  it('não permite trocar e-mail nem senha por aqui (campos ignorados)', async () => {
    const { user, auth } = await createTestUser();

    const res = await api.patch(ME).set(auth).send({ name: 'Nome Válido', email: 'outro@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.email).toBe(user.email);
  });

  it('valida o nome (400)', async () => {
    const { auth } = await createTestUser();

    const tooShort = await api.patch(ME).set(auth).send({ name: 'A' });
    const missing = await api.patch(ME).set(auth).send({});

    expect(tooShort.status).toBe(400);
    expect(fieldsOf(tooShort)).toContain('body.name');
    expect(missing.status).toBe(400);
  });

  it('401 sem token', async () => {
    const res = await api.patch(ME).send({ name: 'Nome Válido' });

    expect(res.status).toBe(401);
  });
});

describe('Rastreabilidade (X-Request-Id)', () => {
  it('toda resposta traz um X-Request-Id, também repetido no corpo do erro', async () => {
    const res = await api.get(ME);

    expect(res.headers['x-request-id']).toEqual(expect.any(String));
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('reaproveita um X-Request-Id válido enviado pelo cliente', async () => {
    const res = await api.get(ME).set('X-Request-Id', 'meu-id-de-teste-123');

    expect(res.headers['x-request-id']).toBe('meu-id-de-teste-123');
  });

  it('ignora um X-Request-Id com formato suspeito e gera outro', async () => {
    const res = await api.get(ME).set('X-Request-Id', 'id com espaços!');

    expect(res.headers['x-request-id']).not.toBe('id com espaços!');
  });
});