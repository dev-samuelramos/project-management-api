// Valores permitidos (espelham os CHECKs da tabela tasks)
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];


export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];


export type Task = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  createdBy: string | null;
  dueDate: Date | null;
  completedAt: Date | null; // preenchido pelo service quando a tarefa vai para DONE
  createdAt: Date;
  updatedAt: Date;
};


export type TaskSortBy = 'createdAt' | 'dueDate' | 'priority';

export type TaskFilters = {
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  search?: string; // busca em título + descrição (full-text em português)
  sortBy: TaskSortBy;
  order: 'asc' | 'desc';
};

// Máquina de estados: de qual status para quais é permitido mudar.
// Ajuste livremente ao fluxo do seu time (ex.: permitir TODO → DONE).
export const ALLOWED_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  TODO: ['IN_PROGRESS', 'CANCELED'],
  IN_PROGRESS: ['TODO', 'IN_REVIEW', 'DONE', 'CANCELED'],
  IN_REVIEW: ['IN_PROGRESS', 'DONE', 'CANCELED'],
  DONE: ['IN_PROGRESS'],  // reabrir
  CANCELED: ['TODO'],     // reabrir
};