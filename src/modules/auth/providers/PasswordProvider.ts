import { comparePassword } from '../../../shared/utils/comparePassword';
import { hashPassword } from '../../../shared/utils/hashPassword';


// Encapsula o bcrypt. No service ele é injetado, então nos testes unitários
// dá para trocar por um falso (mock) sem rodar o bcrypt de verdade.
export class PasswordProvider {
    hash(plain: string): Promise<string> {
        return hashPassword(plain);
    }

    compare(plain: string, hash: string): Promise<boolean> {
    return comparePassword(plain, hash);
 }
}