import { Request, Response } from 'express';
import { buildPaginatedResponse, getPagination } from '../../../shared/utils/pagination';
import { getActor } from '../middlewares/loadMembership';
import { ListMembersQuery } from '../schemas/MembershipSchema';
import { MembershipService } from '../services/MembershipService';


export class MembershipController {
    constructor(private readonly membershipService: MembershipService) {}

    list = async (req: Request, res: Response): Promise<void> => {
        const { page, limit } = req.query as unknown as ListMembersQuery; // já validado e convertido
        const pagination = getPagination(page, limit);

        const { items, total } = await this.membershipService.list(getActor(req), pagination);
        res.json(buildPaginatedResponse(items, total, pagination));
    };

    add = async (req: Request, res: Response): Promise<void> => {
        res.status(201).json(await this.membershipService.add(getActor(req), req.body));
    };

     updateRole = async (req: Request, res: Response): Promise<void> => {
        res.json(await this.membershipService.updateRole(getActor(req), String(req.params.userId), req.body));
     };

      remove = async (req: Request, res: Response): Promise<void> => {
        await this.membershipService.remove(getActor(req), String(req.params.userId));
        res.status(204).send();
      };
}