import { Request, Response } from 'express';
import { buildPaginatedResponse, getPagination } from '../../../shared/utils/pagination';
import { getActor } from '../../memberships/middlewares/loadMembership';
import { ListTasksQuery } from '../schemas/TaskSchema';
import { TaskService } from '../services/TaskService';

export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    // page/limit viram paginação; o resto (status, priority, search, sortBy...) são os filtros
    const { page, limit, ...filters } = req.query as unknown as ListTasksQuery;
    const pagination = getPagination(page, limit);

    const { items, total } = await this.taskService.list(
      getActor(req),
      String(req.params.projectId),
      filters,
      pagination,
    );
    res.json(buildPaginatedResponse(items, total, pagination));
  };

  get = async (req: Request, res: Response): Promise<void> => {
    res.json(await this.taskService.get(getActor(req), String(req.params.projectId), String(req.params.taskId)));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const task = await this.taskService.create(getActor(req), String(req.params.projectId), req.body);
    res.status(201).json(task);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const task = await this.taskService.update(
      getActor(req),
      String(req.params.projectId),
      String(req.params.taskId),
      req.body,
    );
    res.json(task);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    await this.taskService.remove(getActor(req), String(req.params.projectId), String(req.params.taskId));
    res.status(204).send();
  };
}