import type { ITokenPayload } from '../interfaces/ITokenPayload';
import type { MembershipRole } from '../interfaces/IAuthenticatedRequest';


// Estende o tipo Request do Express com os campos que nossos middlewares preenchem
declare global {
    namespace Express {
        interface Request{
           requestId: string;          // preenchido por requestId.ts
           user?: ITokenPayload;       // preenchido por authenticate.ts
           membership?: {              // preenchido depois pelo módulo memberships
            organizationId: string;
            role: MembershipRole;
           };
        }
    }
    
}

export {};