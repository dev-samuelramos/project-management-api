import { AuditService } from '../modules/audit/services/AuditService';
import { CommentController } from '../modules/comments/controllers/CommentController';
import { CommentRepository } from '../modules/comments/repositories/CommentRepository';
import { CommentService } from '../modules/comments/services/CommentService';
import { MembershipRepository } from '../modules/memberships/repositories/MembershipRepository';
import { ProjectRepository } from '../modules/projects/repositories/ProjectRepository';
import { TaskController } from '../modules/tasks/controllers/TaskController';
import { TaskRepository } from '../modules/tasks/repositories/TaskRepository';
import { TaskService } from '../modules/tasks/services/TaskService';

type TasksDeps = {
  projectRepository: ProjectRepository;
  membershipRepository: MembershipRepository;
  auditService: AuditService;
};

// Monta tasks e comments juntos: comentários dependem do TaskRepository
export function buildTasksContainer({ projectRepository, membershipRepository, auditService }: TasksDeps) {
  // ---------- tasks ----------
  const taskRepository = new TaskRepository();
  const taskService = new TaskService(taskRepository, projectRepository, membershipRepository, auditService);
  const taskController = new TaskController(taskService);

  // ---------- comments ----------
  const commentRepository = new CommentRepository();
  const commentService = new CommentService(commentRepository, taskRepository, auditService);
  const commentController = new CommentController(commentService);

  return { taskController, commentController };
}