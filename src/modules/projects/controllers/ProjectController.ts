import { Request, Response } from 'express';
import { buildPaginatedResponse, getPagination } from '../../../shared/utils/pagination';
import { getActor } from '../../memberships/middlewares/loadMembership';
import { ListProjectsQuery } from '../schemas/ProjectSchema';
import { ProjectService } from '../services/ProjectService';


export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    // page e limit viram paginação; o que sobra (status, search) são os filtros
    const { page, limit, ...filters } = req.query as unknown as ListProjectsQuery;
    const pagination = getPagination(page, limit);

    const { items, total } = await this.projectService.list(getActor(req), filters, pagination);
    res.json(buildPaginatedResponse(items, total, pagination));
  };

  get = async (req: Request, res: Response): Promise<void> => {
    res.json(await this.projectService.get(getActor(req), String(req.params.projectId)));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    res.status(201).json(await this.projectService.create(getActor(req), req.body));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    res.json(await this.projectService.update(getActor(req), String(req.params.projectId), req.body));
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    await this.projectService.remove(getActor(req), String(req.params.projectId));
    res.status(204).send();
  };
}