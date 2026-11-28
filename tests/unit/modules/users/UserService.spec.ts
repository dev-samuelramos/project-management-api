import { UserRepository } from '../../../../src/modules/users/repositories/UserRepository';
import { UserService } from '../../../../src/modules/users/services/UserService';
import { createMock, IDS, makeUser, MockOf } from '../../../helpers/mocks';

describe('UserService', () => {
  let userRepository: MockOf<UserRepository>;
  let service: UserService;

  // Mocks novos a cada teste: nenhum teste herda configuração do anterior
  beforeEach(() => {
    userRepository = createMock<UserRepository>(['findById', 'findByEmail', 'create', 'update']);
    service = new UserService(userRepository as unknown as UserRepository);
  });

  describe('getById', () => {
    it('devolve o usuário SEM o hash da senha', async () => {
      userRepository.findById.mockResolvedValue(makeUser());

      const result = await service.getById(IDS.user);

      expect(result).toMatchObject({ id: IDS.user, email: 'ana@example.com' });
      expect(result).not.toHaveProperty('passwordHash');
      expect(result).not.toHaveProperty('isActive');
    });

    it('lança 404 quando o usuário não existe', async () => {
      userRepository.findById.mockResolvedValue(null);

      await expect(service.getById(IDS.user)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('trata usuário inativo como inexistente (404)', async () => {
      userRepository.findById.mockResolvedValue(makeUser({ isActive: false }));

      await expect(service.getById(IDS.user)).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe('updateProfile', () => {
    it('atualiza o nome e devolve o perfil público', async () => {
      userRepository.update.mockResolvedValue(makeUser({ name: 'Ana Maria' }));

      const result = await service.updateProfile(IDS.user, { name: 'Ana Maria' });

      expect(userRepository.update).toHaveBeenCalledWith(IDS.user, { name: 'Ana Maria' });
      expect(result.name).toBe('Ana Maria');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('lança 404 quando o usuário não existe', async () => {
      userRepository.update.mockResolvedValue(null);

      await expect(service.updateProfile(IDS.user, { name: 'Ana Maria' })).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });
});