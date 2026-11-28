import dotenv from 'dotenv';
import {boolean, z} from 'zod'


// Em testes carrega o .env.test; nos demais casos carrega o .env
dotenv.config({path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env'});

// Schema que descreve e valida TODAS as variáveis de ambiente da aplicação
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  // z.coerce converte a string do .env para número
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),

  // Segredos com tamanho mínimo para evitar valores fracos
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET precisa de 32+ caracteres'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET precisa de 32+ caracteres'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // Lista separada por vírgula vira array de strings
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
});

// safeParse não lança exceção: permite mostrar um erro claro e encerrar
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Variáveis de ambiente inválidas:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1); // Não faz sentido subir a API com configuração quebrada
}

// Objeto tipado e validado, usado no resto do projeto no lugar de process.env
export const env = parsed.data;