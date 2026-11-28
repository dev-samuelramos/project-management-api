import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/utils/pagination';
import { PROJECT_STATUSES } from '../entities/Project';


// Data no formato AAAA-MM-DD (o Zod já rejeita datas impossíveis, como 2026-02-30)
const isoDate = z.iso.date('Use o formato AAAA-MM-DD');


const name = z.string().trim().min(2, 'O nome deve ter ao menos 2 caracteres').max(150);


export const createProjectSchema = z.object({
  name,
  description: z.string().trim().max(5000).optional(),
  status: z.enum(PROJECT_STATUSES).optional(), // se não vier, o service usa ACTIVE
  startDate: isoDate.nullish(),
  dueDate: isoDate.nullish(),
});


// No update NÃO usamos .default(): um default sobrescreveria campos que o cliente não enviou.
// Os campos opcionais aceitam null para "limpar" o valor.
export const updateProjectSchema = z
  .object({
    name: name.optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    startDate: isoDate.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar',
  });


  // Os schemas de params precisam listar TODOS os parâmetros da rota (inclusive o orgId do router pai)
export const orgParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
});

export const projectParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
  projectId: z.string().uuid('projectId inválido'),
});

export const listProjectsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PROJECT_STATUSES).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;