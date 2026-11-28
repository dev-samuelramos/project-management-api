import { PasswordProvider } from '../../../../src/modules/auth/providers/PasswordProvider';
import { TokenProvider } from '../../../../src/modules/auth/providers/TokenProvider';
import { AuthRepository, RefreshTokenRecord } from '../../../../src/modules/auth/repositories/AuthRepository';
import { AuthService } from '../../../../src/modules/auth/services/AuthService';
import { UserRepository } from '../../../../src/modules/users/repositories/UserRepository';
import { withTransaction } from '../../../../src/shared/database/transaction';
import { AppError } from '../../../../src/shared/errors/AppError';
import { ErrorCodes } from '../../../../src/shared/errors/ErrorCodes';
import { createMock, makeUser, MockOf } from '../../../helpers/mocks';

// Substitui a transação real (que abriria conexão com o banco) por uma que apenas
// executa a função recebida, entregando um "client" falso. O jest.mock é içado
// automaticamente para antes dos imports.
jest.mock('../../../../src/shared/database/transaction', () => ({
  withTransaction: jest.fn(async (work: (client: unknown) => Promise<unknown>) => work({ fakeClient: true })),
}));

describe('AuthService', () => {
  let userRepository: MockOf<UserRepository>;
  let authRepository: MockOf<AuthRepository>;
  let passwordProvider: MockOf<PasswordProvider>;
  let tokenProvider: MockOf<TokenProvider>;
  let service: AuthService;

  const REFRESH_TOKEN = 'old-refresh-token';
  const payload = { sub: makeUser().id, jti: 'jti-1', family: 'family-1' };

  // Registro do refresh token "armazenado no banco", válido e não revogado
  const stored = (overrides: Partial<RefreshTokenRecord> = {}): RefreshTokenRecord => ({
    id: 'jti-1',
    userId: makeUser().id,
    familyId: 'family-1',
    tokenHash: 'stored-hash',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    ...overrides,
  });

  beforeEach(() => {
    userRepository = createMock<UserRepository>(['findById', 'findByEmail', 'create', 'update']);
    authRepository = createMock<AuthRepository>([
      'createRefreshToken',
      'findRefreshTokenByHash',
      'revokeToken',
      'revokeFamily',
      'revokeAllForUser',
    ]);
    passwordProvider = createMock<PasswordProvider>(['hash', 'compare']);
    tokenProvider = createMock<TokenProvider>([
      'signAccessToken',
      'signRefreshToken',
      'verifyAccessToken',
      'verifyRefreshToken',
      'hash',
    ]);

    // Comportamentos padrão (cada teste sobrescreve o que precisar)
    tokenProvider.signAccessToken.mockReturnValue('access-token');
    tokenProvider.signRefreshToken.mockReturnValue({
      token: 'refresh-token',
      hash: 'refresh-hash',
      expiresAt: new Date(Date.now() + 60_000),
    });
    tokenProvider.hash.mockReturnValue('stored-hash');
    authRepository.createRefreshToken.mockResolvedValue(undefined);
    authRepository.revokeFamily.mockResolvedValue(undefined);
    authRepository.revokeAllForUser.mockResolvedValue(undefined);

    service = new AuthService(
      userRepository as unknown as UserRepository,
      authRepository as unknown as AuthRepository,
      passwordProvider as unknown as PasswordProvider,
      tokenProvider as unknown as TokenProvider,
    );
  });

  // ---------------------------------------------------------------- register
  describe('register', () => {
    const input = { name: 'Ana Souza', email: 'ana@example.com', password: 'senha12345' };

    it('cria o usuário, grava só o hash do refresh token e devolve os tokens', async () => {
      userRepository.findByEmail.mockResolvedValue(null);
      passwordProvider.hash.mockResolvedValue('hashed-password');
      userRepository.create.mockResolvedValue(makeUser());

      const result = await service.register(input);

      // A senha é hasheada e só o hash vai ao repositório
      expect(passwordProvider.hash).toHaveBeenCalledWith('senha12345');
      expect(userRepository.create).toHaveBeenCalledWith({
        name: 'Ana Souza',
        email: 'ana@example.com',
        passwordHash: 'hashed-password',
      });

      // Resposta: tokens + usuário público (sem hash)
      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user).not.toHaveProperty('passwordHash');

      // No banco vai o HASH do refresh token, nunca o token puro
      const saved = authRepository.createRefreshToken.mock.calls[0]?.[0];
      expect(saved).toMatchObject({ userId: makeUser().id, tokenHash: 'refresh-hash' });
      expect(saved).not.toHaveProperty('token');

      // O id gravado no banco é o mesmo "jti" colocado dentro do JWT
      const signedPayload = tokenProvider.signRefreshToken.mock.calls[0]?.[0];
      expect(saved).toMatchObject({ id: signedPayload?.jti, familyId: signedPayload?.family });
    });

    it('recusa e-mail já cadastrado (409) sem criar nada', async () => {
      userRepository.findByEmail.mockResolvedValue(makeUser());

      await expect(service.register(input)).rejects.toMatchObject({
        statusCode: 409,
        code: ErrorCodes.EMAIL_ALREADY_EXISTS,
      });

      expect(passwordProvider.hash).not.toHaveBeenCalled();
      expect(userRepository.create).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------------- login
  describe('login', () => {
    const input = { email: 'ana@example.com', password: 'senha12345' };

    it('autentica com credenciais corretas', async () => {
      userRepository.findByEmail.mockResolvedValue(makeUser());
      passwordProvider.compare.mockResolvedValue(true);

      const result = await service.login(input);

      expect(passwordProvider.compare).toHaveBeenCalledWith('senha12345', 'hashed-password');
      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('recusa e-mail inexistente com a mesma resposta de senha errada', async () => {
      userRepository.findByEmail.mockResolvedValue(null);

      await expect(service.login(input)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.INVALID_CREDENTIALS,
      });
      expect(passwordProvider.compare).not.toHaveBeenCalled();
    });

    it('recusa senha incorreta', async () => {
      userRepository.findByEmail.mockResolvedValue(makeUser());
      passwordProvider.compare.mockResolvedValue(false);

      await expect(service.login(input)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.INVALID_CREDENTIALS,
      });
      expect(authRepository.createRefreshToken).not.toHaveBeenCalled();
    });

    it('recusa usuário inativo mesmo com a senha certa', async () => {
      userRepository.findByEmail.mockResolvedValue(makeUser({ isActive: false }));
      passwordProvider.compare.mockResolvedValue(true);

      await expect(service.login(input)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.INVALID_CREDENTIALS,
      });
    });
  });

  // ----------------------------------------------------------------- refresh
  describe('refresh', () => {
    it('faz a rotação: cria um token novo na mesma família e revoga o antigo', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(stored());
      userRepository.findById.mockResolvedValue(makeUser());
      authRepository.revokeToken.mockResolvedValue(true);

      const result = await service.refresh(REFRESH_TOKEN);

      expect(result).toEqual({ accessToken: 'access-token', refreshToken: 'refresh-token' });

      // Novo token gravado na MESMA família, dentro da transação (2º argumento = client)
      expect(authRepository.createRefreshToken).toHaveBeenCalledWith(
        expect.objectContaining({ familyId: 'family-1', tokenHash: 'refresh-hash' }),
        expect.anything(),
      );

      // O token antigo é revogado apontando para o novo
      const created = authRepository.createRefreshToken.mock.calls[0]?.[0];
      expect(authRepository.revokeToken).toHaveBeenCalledWith('jti-1', created?.id, expect.anything());
    });

    it('recusa token que não existe no banco', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(null);

      await expect(service.refresh(REFRESH_TOKEN)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.TOKEN_INVALID,
      });
      expect(authRepository.revokeToken).not.toHaveBeenCalled();
    });

    it('recusa token cujo jti não bate com o registro do banco', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(stored({ id: 'outro-jti' }));

      await expect(service.refresh(REFRESH_TOKEN)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.TOKEN_INVALID,
      });
    });

    it('detecta REUSO de token já revogado e derruba a família inteira', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(stored({ revokedAt: new Date() }));

      await expect(service.refresh(REFRESH_TOKEN)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.TOKEN_INVALID,
      });

      expect(authRepository.revokeFamily).toHaveBeenCalledWith('family-1');
      expect(withTransaction).not.toHaveBeenCalled(); // nenhum token novo é emitido
    });

    it('recusa quando o usuário foi desativado', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(stored());
      userRepository.findById.mockResolvedValue(makeUser({ isActive: false }));

      await expect(service.refresh(REFRESH_TOKEN)).rejects.toMatchObject({ statusCode: 401 });
      expect(withTransaction).not.toHaveBeenCalled();
    });

    it('recusa quando outra requisição já consumiu o token (corrida)', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(stored());
      userRepository.findById.mockResolvedValue(makeUser());
      authRepository.revokeToken.mockResolvedValue(false); // o UPDATE não afetou nenhuma linha

      await expect(service.refresh(REFRESH_TOKEN)).rejects.toMatchObject({
        statusCode: 401,
        code: ErrorCodes.TOKEN_INVALID,
      });
    });

    it('propaga o erro de JWT inválido/expirado sem consultar o banco', async () => {
      tokenProvider.verifyRefreshToken.mockImplementation(() => {
        throw AppError.unauthorized('Token expirado', ErrorCodes.TOKEN_EXPIRED);
      });

      await expect(service.refresh(REFRESH_TOKEN)).rejects.toMatchObject({ code: ErrorCodes.TOKEN_EXPIRED });
      expect(authRepository.findRefreshTokenByHash).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------------ logout
  describe('logout', () => {
    it('revoga a família do token informado', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(stored());

      await service.logout(REFRESH_TOKEN);

      expect(authRepository.revokeFamily).toHaveBeenCalledWith('family-1');
    });

    it('é idempotente: token inválido não gera erro nem revoga nada', async () => {
      tokenProvider.verifyRefreshToken.mockImplementation(() => {
        throw AppError.unauthorized('Token inválido', ErrorCodes.TOKEN_INVALID);
      });

      await expect(service.logout(REFRESH_TOKEN)).resolves.toBeUndefined();
      expect(authRepository.revokeFamily).not.toHaveBeenCalled();
    });

    it('não faz nada quando o token não está no banco', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockResolvedValue(null);

      await expect(service.logout(REFRESH_TOKEN)).resolves.toBeUndefined();
      expect(authRepository.revokeFamily).not.toHaveBeenCalled();
    });

    it('propaga erros inesperados (que não são AppError)', async () => {
      tokenProvider.verifyRefreshToken.mockReturnValue(payload);
      authRepository.findRefreshTokenByHash.mockRejectedValue(new Error('banco fora do ar'));

      await expect(service.logout(REFRESH_TOKEN)).rejects.toThrow('banco fora do ar');
    });
  });

  // --------------------------------------------------------------- logoutAll
  describe('logoutAll', () => {
    it('revoga todos os tokens do usuário', async () => {
      await service.logoutAll(makeUser().id);

      expect(authRepository.revokeAllForUser).toHaveBeenCalledWith(makeUser().id);
    });
  });
});