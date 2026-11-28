import { AppError } from '../../../shared/errors/AppError';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { AuditService } from '../../audit/services/AuditService';
import { Actor } from '../../memberships/entities/Membership';
import { TaskRepository } from '../../tasks/repositories/TaskRepository';
import { Comment, CommentWithAuthor } from '../entities/Comment';
import { CommentRepository } from '../repositories/CommentRepository';
import { CreateCommentInput, UpdateCommentInput } from '../schemas/CommentSchema';

export class CommentService {
  constructor(
    private readonly commentRepository: CommentRepository,
    private readonly taskRepository: TaskRepository,
    private readonly auditService: AuditService,
  ) {}

  async list(
    actor: Actor,
    projectId: string,
    taskId: string,
    pagination: PaginationParams,
  ): Promise<PagedResult<CommentWithAuthor>> {
    await this.assertTaskExists(actor, projectId, taskId);
    return this.commentRepository.listByTask(taskId, pagination);
  }

  async create(actor: Actor, projectId: string, taskId: string, data: CreateCommentInput): Promise<Comment> {
    await this.assertTaskExists(actor, projectId, taskId);

    const comment = await this.commentRepository.create({
      taskId,
      authorId: actor.userId,
      content: data.content,
    });

    await this.auditService.log(actor, 'comment.created', 'comment', comment.id, { taskId });
    return comment;
  }

  // Só o AUTOR edita o próprio comentário (nem OWNER nem ADMIN editam o texto dos outros)
  async update(
    actor: Actor,
    projectId: string,
    taskId: string,
    commentId: string,
    data: UpdateCommentInput,
  ): Promise<Comment> {
    await this.assertTaskExists(actor, projectId, taskId);
    const current = await this.getOrFail(taskId, commentId);

    if (current.authorId !== actor.userId) {
      throw AppError.forbidden('Somente o autor pode editar o comentário');
    }

    const comment = await this.commentRepository.update(taskId, commentId, data.content);
    if (!comment) throw AppError.notFound('Comentário não encontrado');

    await this.auditService.log(actor, 'comment.updated', 'comment', comment.id, { taskId });
    return comment;
  }

  // O autor apaga o próprio comentário; OWNER e ADMIN podem moderar (apagar de qualquer pessoa)
  async remove(actor: Actor, projectId: string, taskId: string, commentId: string): Promise<void> {
    await this.assertTaskExists(actor, projectId, taskId);
    const current = await this.getOrFail(taskId, commentId);

    const isAuthor = current.authorId === actor.userId;
    const canModerate = actor.role === 'OWNER' || actor.role === 'ADMIN';

    if (!isAuthor && !canModerate) {
      throw AppError.forbidden('Você só pode apagar os seus próprios comentários');
    }

    await this.commentRepository.delete(taskId, commentId);

    await this.auditService.log(actor, 'comment.deleted', 'comment', current.id, {
      taskId,
      moderated: !isAuthor, // true quando um OWNER/ADMIN apagou comentário de outra pessoa
    });
  }

  // ---------- Auxiliares privados ----------

  // Confere (com JOIN em projects) que a tarefa é desta organização e deste projeto
  private async assertTaskExists(actor: Actor, projectId: string, taskId: string): Promise<void> {
    const task = await this.taskRepository.findById(actor.organizationId, projectId, taskId);
    if (!task) throw AppError.notFound('Tarefa não encontrada');
  }

  private async getOrFail(taskId: string, commentId: string): Promise<Comment> {
    const comment = await this.commentRepository.findById(taskId, commentId);
    if (!comment) throw AppError.notFound('Comentário não encontrado');
    return comment;
  }
}