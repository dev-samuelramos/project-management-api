import { randomUUID } from 'node:crypto';
import { Queryable } from '../../../shared/database/query';
import { withTransaction } from '../../../shared/database/transaction';
import { AppError } from '../../../shared/errors/AppError';
import { ErrorCodes } from '../../../shared/errors/ErrorCodes';
import { PublicUser, toPublicUser, User } from '../../users/entities/User';
import { UserRepository } from '../../users/repositories/UserRepository';
import { PasswordProvider } from '../providers/PasswordProvider';
import { TokenProvider } from '../providers/TokenProvider';
import { AuthRepository } from '../repositories/AuthRepository';
import { LoginInput, RegisterInput } from '../schemas/AuthSchema';

export type AuthTokens = { accessToken: string; refreshToken: string };
export type AuthResult = AuthTokens & { user: PublicUser };

export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly authRepository: AuthRepository,
    private readonly passwordProvider: PasswordProvider,
    private readonly tokenProvider: TokenProvider,
  ) {}

  async register(data: RegisterInput): Promise<AuthResult> {
    const existing = await this.userRepository.findByEmail(data.email);
    if (existing) {
      throw AppError.conflict('E-mail já cadastrado', ErrorCodes.EMAIL_ALREADY_EXISTS);
    }

    const passwordHash = await this.passwordProvider.hash(data.password);
    const user = await this.userRepository.create({ name: data.name, email: data.email, passwordHash });

    // Novo login = nova "família" de refresh tokens
    const { tokens } = await this.issueTokens(user, randomUUID());
    return { user: toPublicUser(user), ...tokens };
  }

  async login(data: LoginInput): Promise<AuthResult> {
    const user = await this.userRepository.findByEmail(data.email);
    const passwordOk = user ? await this.passwordProvider.compare(data.password, user.passwordHash) : false;

    // Mesma mensagem para "e-mail não existe" e "senha errada": não revela quais e-mails existem
    if (!user || !user.isActive || !passwordOk) {
      throw AppError.unauthorized('E-mail ou senha inválidos', ErrorCodes.INVALID_CREDENTIALS);
    }

    const { tokens } = await this.issueTokens(user, randomUUID());
    return { user: toPublicUser(user), ...tokens };
  }

  // Troca um refresh token por um par novo (rotação): o token antigo deixa de valer.
  async refresh(refreshToken: string): Promise<AuthTokens> {
    // 1) Assinatura e validade do JWT (lança AppError se inválido/expirado)
    const payload = this.tokenProvider.verifyRefreshToken(refreshToken);

    // 2) O token precisa existir no banco e ser o mesmo identificado no JWT
    const stored = await this.authRepository.findRefreshTokenByHash(this.tokenProvider.hash(refreshToken));
    if (!stored || stored.id !== payload.jti) {
      throw AppError.unauthorized('Refresh token inválido', ErrorCodes.TOKEN_INVALID);
    }

    // 3) Token já usado sendo apresentado de novo = possível roubo.
    //    Revoga a cadeia inteira: quem estiver com algum token dessa família precisa logar de novo.
    if (stored.revokedAt) {
      await this.authRepository.revokeFamily(stored.familyId);
      throw AppError.unauthorized('Refresh token já utilizado. Faça login novamente', ErrorCodes.TOKEN_INVALID);
    }

    const user = await this.userRepository.findById(stored.userId);
    if (!user || !user.isActive) {
      throw AppError.unauthorized('Usuário inativo ou inexistente');
    }

    // 4) Cria o novo token e revoga o antigo na MESMA transação (ou faz os dois, ou nenhum)
    return withTransaction(async (client) => {
      const { tokens, refreshTokenId } = await this.issueTokens(user, stored.familyId, client);

      const revoked = await this.authRepository.revokeToken(stored.id, refreshTokenId, client);
      if (!revoked) {
        // Outra requisição usou este token no mesmo instante; o rollback descarta o novo
        throw AppError.unauthorized('Refresh token já utilizado', ErrorCodes.TOKEN_INVALID);
      }
      return tokens;
    });
  }

  // Encerra a sessão (revoga a família do token). É idempotente: token inválido não gera erro.
  async logout(refreshToken: string): Promise<void> {
    try {
      this.tokenProvider.verifyRefreshToken(refreshToken);
      const stored = await this.authRepository.findRefreshTokenByHash(this.tokenProvider.hash(refreshToken));
      if (stored) await this.authRepository.revokeFamily(stored.familyId);
    } catch (error) {
      if (!(error instanceof AppError)) throw error; // token inválido/expirado: nada a revogar
    }
  }

  // Encerra TODAS as sessões do usuário
  async logoutAll(userId: string): Promise<void> {
    await this.authRepository.revokeAllForUser(userId);
  }

  // Gera o par de tokens e grava o hash do refresh token no banco
  private async issueTokens(
    user: User,
    familyId: string,
    executor?: Queryable,
  ): Promise<{ tokens: AuthTokens; refreshTokenId: string }> {
    const refreshTokenId = randomUUID(); // vira o "jti" do JWT e o id da linha no banco

    const accessToken = this.tokenProvider.signAccessToken({ sub: user.id, email: user.email });
    const refresh = this.tokenProvider.signRefreshToken({ sub: user.id, jti: refreshTokenId, family: familyId });

    await this.authRepository.createRefreshToken(
      {
        id: refreshTokenId,
        userId: user.id,
        familyId,
        tokenHash: refresh.hash, // só o hash é salvo
        expiresAt: refresh.expiresAt,
      },
      executor,
    );

    return { tokens: { accessToken, refreshToken: refresh.token }, refreshTokenId };
  }
}