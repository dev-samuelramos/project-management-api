import { z } from 'zod';


// Normaliza (trim + minúsculas) ANTES de validar o formato
const email = z.string().trim().toLowerCase().email('E-mail inválido').max(255);


export const registerSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter ao menos 2 caracteres').max(120),
  email,
  // Máximo de 72: o bcrypt ignora tudo que passa de 72 bytes
  password: z
    .string()
    .min(8, 'A senha deve ter ao menos 8 caracteres')
    .max(72, 'A senha deve ter no máximo 72 caracteres'),
});


export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe a senha').max(72),
});


export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Informe o refresh token'),
});


export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;