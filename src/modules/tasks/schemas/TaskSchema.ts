import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/utils/pagination';
import { TASK_PRIORITIES, TASK_STATUSES } from '../entities/Task';

const uuid = (label: string) => z.string().uuid(`${label} inválido`);

// Data e hora ISO 8601 com fuso, ex.: 2026-12-31T23:59:00Z ou 2026-12-31T20:59:00-03:00
const isoDateTime = z.iso.datetime({
  offset: true,
  message: 'Use data/hora ISO 8601, ex.: 2026-12-31T23:59:00Z',
});

const title = z.string().trim().min(2, 'O título deve ter ao menos 2 caracteres').max(200);


// O status inicial é sempre TODO (por isso não aparece aqui)
export const createTaskSchema = z.object({
  title,
  description: z.string().trim().max(10000).optional(),
  priority: z.enum(TASK_PRIORITIES).default('MEDIUM'),
  assigneeId: uuid('assigneeId').nullish(),
  dueDate: isoDateTime.nullish(),
});


// Sem .default() aqui: um default sobrescreveria o que o cliente não enviou
export const updateTaskSchema = z
  .object({
    title: title.optional(),
    description: z.string().trim().max(10000).nullable().optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeId: uuid('assigneeId').nullable().optional(), // null = remover o responsável
    dueDate: isoDateTime.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar',
  });

export const projectParamsSchema = z.object({
  orgId: uuid('orgId'),
  projectId: uuid('projectId'),
});

export const taskParamsSchema = z.object({
  orgId: uuid('orgId'),
  projectId: uuid('projectId'),
  taskId: uuid('taskId'),
});

export const listTasksQuerySchema = paginationQuerySchema.extend({
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: uuid('assigneeId').optional(),
  search: z.string().trim().min(1).max(100).optional(),
  sortBy: z.enum(['createdAt', 'dueDate', 'priority']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;