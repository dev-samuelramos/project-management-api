export type Comment = {
  id: string;
  taskId: string;
  authorId: string | null; // null se o usuário autor foi removido (ON DELETE SET NULL)
  content: string;
  createdAt: Date;
  updatedAt: Date;
};

// Comentário com o nome do autor (usado na listagem)
export type CommentWithAuthor = Comment & {
  authorName: string | null;
};