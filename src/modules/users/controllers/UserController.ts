import { Request, Response } from 'express';
import { IAuthenticatedRequest } from '../../../shared/interfaces';
import { UserService } from '../services/UserService';

export class UserController {
    constructor(private readonly userService: UserService) {}

    // Arrow functions mantêm o "this" correto quando passadas direto para o router.
  // O controller só traduz HTTP ↔ service; a regra de negócio fica no service.
   me = async (req: Request, res: Response): Promise<void> => {
    const { user } = req as IAuthenticatedRequest; // authenticate já garantiu o req.user
    res.json(await this.userService.getById(user.sub));
   };


   updateMe = async (req: Request, res: Response): Promise<void> => {
    const { user } = req as IAuthenticatedRequest;
    res.json(await this.userService.updateProfile(user.sub, req.body));
   };
}