import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/utils/pagination';

// O .trim() vem antes do .min(1): um comentário só com espaços é rejeitado
const content = z.string().trim().min(1, 'O comentário não pode ficar vazio').max(5000);

export const createCommentSchema = z.object({ content });
export const updateCommentSchema = z.object({ content });

export const taskParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
  projectId: z.string().uuid('projectId inválido'),
  taskId: z.string().uuid('taskId inválido'),
});

export const commentParamsSchema = z.object({
  orgId: z.string().uuid('orgId inválido'),
  projectId: z.string().uuid('projectId inválido'),
  taskId: z.string().uuid('taskId inválido'),
  commentId: z.string().uuid('commentId inválido'),
});

export const listCommentsQuerySchema = paginationQuerySchema;

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type ListCommentsQuery = z.infer<typeof listCommentsQuerySchema>;