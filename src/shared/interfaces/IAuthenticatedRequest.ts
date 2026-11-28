import { Request } from 'express';
import { ITokenPayload } from './ITokenPayload';


// Papéis possíveis de um membro dentro de uma organização.
// Fica aqui para ser reaproveitado no middleware authorize e nos schemas Zod.
export const MEMBERSHIP_ROLES = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

// Request de rotas protegidas: aqui "user" é garantido (não opcional).
// Nos controllers: const { user } = req as IAuthenticatedRequest;
export interface IAuthenticatedRequest extends Request {
    user: ITokenPayload;
}