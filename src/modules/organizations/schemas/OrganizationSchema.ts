import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/utils/pagination';


// Mesmo formato do CHECK da tabela: minúsculas, números e hífens, sem hífen nas pontas
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'O slug deve ter ao menos 3 caracteres')
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use apenas letras minúsculas, números e hífens');


export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter ao menos 2 caracteres').max(120),
  slug: slug.optional(), // se não vier, geramos a partir do nome
});

// O slug é fixo depois de criado (muda a "URL" da organização); só o nome pode mudar
export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
});


export const orgParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
});


export const listOrganizationsQuerySchema = paginationQuerySchema;

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type ListOrganizationsQuery = z.infer<typeof listOrganizationsQuerySchema>;