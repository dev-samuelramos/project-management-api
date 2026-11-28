import { Request, Response } from 'express';
import { buildPaginatedResponse, getPagination } from '../../../shared/utils/pagination';
import { getActor } from '../../memberships/middlewares/loadMembership';
import { ListCommentsQuery } from '../schemas/CommentSchema';
import { CommentService } from '../services/CommentService';

export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const { page, limit } = req.query as unknown as ListCommentsQuery;
    const pagination = getPagination(page, limit);

    const { items, total } = await this.commentService.list(
      getActor(req),
      String(req.params.projectId),
      String(req.params.taskId),
      pagination,
    );
    res.json(buildPaginatedResponse(items, total, pagination));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const comment = await this.commentService.create(
      getActor(req),
      String(req.params.projectId),
      String(req.params.taskId),
      req.body,
    );
    res.status(201).json(comment);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const comment = await this.commentService.update(
      getActor(req),
      String(req.params.projectId),
      String(req.params.taskId),
      String(req.params.commentId),
      req.body,
    );
    res.json(comment);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    await this.commentService.remove(
      getActor(req),
      String(req.params.projectId),
      String(req.params.taskId),
      String(req.params.commentId),
    );
    res.status(204).send();
  };
}