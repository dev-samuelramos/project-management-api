import { query, queryOne, Queryable } from '../../../shared/database/query';
import { PagedResult } from '../../../shared/interfaces';
import { PaginationParams } from '../../../shared/utils/pagination';
import { Comment, CommentWithAuthor } from '../entities/Comment';

const columns = (a: string) => `${a}.id,
  ${a}.task_id    AS "taskId",
  ${a}.author_id  AS "authorId",
  ${a}.content,
  ${a}.created_at AS "createdAt",
  ${a}.updated_at AS "updatedAt"`;

export type NewComment = { taskId: string; authorId: string; content: string };

export class CommentRepository {
  // Ordem cronológica (do mais antigo para o mais novo), como numa conversa.
  // O service já confirmou que a tarefa pertence à organização.
  async listByTask(taskId: string, { limit, offset }: PaginationParams): Promise<PagedResult<CommentWithAuthor>> {
    const [items, count] = await Promise.all([
      query<CommentWithAuthor>(
        `SELECT ${columns('c')}, u.name AS "authorName"
           FROM comments c
           LEFT JOIN users u ON u.id = c.author_id  -- LEFT: mantém o comentário se o autor sumiu
          WHERE c.task_id = $1
          ORDER BY c.created_at, c.id
          LIMIT $2 OFFSET $3`,
        [taskId, limit, offset],
      ),
      query<{ count: string }>('SELECT count(*) FROM comments WHERE task_id = $1', [taskId]),
    ]);

    return { items: items.rows, total: Number(count.rows[0]?.count ?? 0) };
  }

  findById(taskId: string, commentId: string, executor?: Queryable): Promise<Comment | null> {
    return queryOne<Comment>(
      `SELECT ${columns('c')} FROM comments c WHERE c.id = $1 AND c.task_id = $2`,
      [commentId, taskId],
      executor,
    );
  }

  async create(data: NewComment, executor?: Queryable): Promise<Comment> {
    const comment = await queryOne<Comment>(
      `INSERT INTO comments (task_id, author_id, content)
       VALUES ($1, $2, $3)
       RETURNING ${columns('comments')}`,
      [data.taskId, data.authorId, data.content],
      executor,
    );
    return comment as Comment;
  }

  update(taskId: string, commentId: string, content: string, executor?: Queryable): Promise<Comment | null> {
    return queryOne<Comment>(
      `UPDATE comments SET content = $3
        WHERE id = $1 AND task_id = $2
        RETURNING ${columns('comments')}`,
      [commentId, taskId, content],
      executor,
    );
  }

  async delete(taskId: string, commentId: string, executor?: Queryable): Promise<boolean> {
    const result = await query('DELETE FROM comments WHERE id = $1 AND task_id = $2', [commentId, taskId], executor);
    return (result.rowCount ?? 0) > 0;
  }
}