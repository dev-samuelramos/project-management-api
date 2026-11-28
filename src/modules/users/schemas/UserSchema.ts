import { z } from 'zod';


// PATCH /users/me: por enquanto só o nome pode ser alterado
export const updateMeSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter ao menos 2 caracteres').max(120),
});


export type UpdateMeInput = z.infer<typeof updateMeSchema>;