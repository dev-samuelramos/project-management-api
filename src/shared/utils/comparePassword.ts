import bcrypt from 'bcrypt';


// Compara a senha digitada com o hash salvo no banco
export function comparePassword(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
}