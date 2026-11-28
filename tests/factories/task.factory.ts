import { Task, TaskStatus } from '../../src/modules/tasks/entities/Task';
import { NewTask, TaskRepository } from '../../src/modules/tasks/repositories/TaskRepository';

const taskRepository = new TaskRepository();

let sequence = 0;

type TaskOverrides = Partial<Omit<NewTask, 'projectId' | 'createdBy'>> & {
  status?: TaskStatus; // o INSERT sempre cria como TODO; este campo ajusta logo depois
};

// Cria uma tarefa direto no banco. Uso:
//   createTask(project.id, user.id, { priority: 'HIGH', status: 'IN_PROGRESS' })
export async function createTask(
  projectId: string,
  createdBy: string,
  overrides: TaskOverrides = {},
): Promise<Task> {
  sequence += 1;
  const { status, ...data } = overrides;

  const task = await taskRepository.create({
    projectId,
    createdBy,
    title: `Tarefa ${sequence}`,
    description: null,
    priority: 'MEDIUM',
    assigneeId: null,
    dueDate: null,
    ...data,
  });

  if (!status || status === 'TODO') return task;

  // Mantém a regra de negócio: tarefa DONE tem completedAt preenchido
  const updated = await taskRepository.update(projectId, task.id, {
    status,
    completedAt: status === 'DONE' ? new Date() : null,
  });
  return updated ?? task;
}