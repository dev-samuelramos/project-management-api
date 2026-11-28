import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/utils/pagination';


// Papéis que podem ser atribuídos por aqui (OWNER não: ele nasce com a organização)
const assignableRole = z.enum(['ADMIN', 'MEMBER', 'VIEWER']);


export const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  role: assignableRole.default('MEMBER'),
});


export const updateMemberRoleSchema = z.object({
  role: assignableRole,
});


// IMPORTANTE: o schema de params precisa listar TODOS os params da rota (inclusive
// o orgId vindo do router pai), senão o Zod remove os que não conhece
export const orgParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
});

export const memberParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
  userId: z.string().uuid('userId inválido'),
});


export const listMembersQuerySchema = paginationQuerySchema;

export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>;