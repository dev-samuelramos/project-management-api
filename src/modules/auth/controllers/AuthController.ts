import { Request, Response } from 'express';
import { IAuthenticatedRequest } from '../../../shared/interfaces';
import { AuthService } from '../services/AuthService';


export class AuthController {
    constructor(private readonly authService: AuthService) {}


    register = async (req: Request, res: Response): Promise<void> => {
        res.status(201).json(await this.authService.register(req.body));
    };

    login = async (req: Request, res: Response): Promise<void> => {
        res.json(await this.authService.login(req.body));
    };

    refresh = async (req: Request, res: Response): Promise<void> => {
        res.json(await this.authService.refresh(req.body.refreshToken));
    };

    logout = async (req: Request, res: Response): Promise<void> => {
        await this.authService.logout(req.body.refreshToken);
        res.status(204).send(); // sem corpo
    };

    logoutAll = async (req: Request, res: Response): Promise<void> => {
    const { user } = req as IAuthenticatedRequest;
    await this.authService.logoutAll(user.sub);
    res.status(204).send();
  };
}
