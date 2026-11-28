import { AppError } from '../../../shared/errors/AppError';
import { PublicUser, toPublicUser } from '../entities/User';
import { UserRepository } from '../repositories/UserRepository';
import { UpdateMeInput } from '../schemas/UserSchema';


export class UserService {
  constructor(private readonly userRepository: UserRepository) {}


   // Perfil do usuário autenticado
async getById(id: string): Promise<PublicUser> {
    const user = await this.userRepository.findById(id);
     if (!user || !user.isActive) throw AppError.notFound('Usuário não encontrado');
     return toPublicUser(user);
}


async updateProfile(id: string, data: UpdateMeInput): Promise<PublicUser> {
    const user = await this.userRepository.update(id, data);
    if (!user) throw AppError.notFound('Usuário não encontrado');
    return toPublicUser(user);
  }
}