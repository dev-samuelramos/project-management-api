import { Request, Response } from 'express';
import { IAuthenticatedRequest } from '../../../shared/interfaces';
import { buildPaginatedResponse, getPagination } from '../../../shared/utils/pagination';
import { getActor } from '../../memberships/middlewares/loadMembership';
import { ListOrganizationsQuery } from '../schemas/OrganizationSchema';
import { OrganizationService } from '../services/OrganizationService';



export class OrganizationController {
    constructor(private readonly organizationService: OrganizationService) {}


    create = async (req: Request, res: Response): Promise<void> => {
        const { user } = req as IAuthenticatedRequest;
         const organization = await this.organizationService.create(user.sub, req.body, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
    res.status(201).json(organization);
    };


    // Lista as organizações DO usuário logado
     list = async (req: Request, res: Response): Promise<void> => {
        const { user } = req as IAuthenticatedRequest;
        const { page, limit } = req.query as unknown as ListOrganizationsQuery;
        const pagination = getPagination(page, limit);

        const { items, total } = await this.organizationService.listForUser(user.sub, pagination);
        res.json(buildPaginatedResponse(items, total, pagination));
     };

     get = async (req: Request, res: Response): Promise<void> => {
        res.json(await this.organizationService.getById(getActor(req)));
     };

     update = async (req: Request, res: Response): Promise<void> => {
        res.json(await this.organizationService.update(getActor(req), req.body));
     };

     remove = async (req: Request, res: Response): Promise<void> => {
         await this.organizationService.remove(getActor(req));
         res.status(204).send();
     };
}