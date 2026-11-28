import { MembershipRole } from '../../../shared/interfaces';


export type Membership = {
     id: string;
     organizationId: string;
     userId: string;
     role: MembershipRole;
     createdAt: Date;
     updatedAt: Date;
};


// Membro com dados básicos do usuário (usado na listagem)
export type Member = Membership & {
    userName: string;
    userEmail: string;
};


// Quem está executando a ação, montado a partir da requisição (ver getActor).
// Os services usam para autorizar e para a auditoria.
export type Actor = {
    userId: string;
    organizationId: string;
    role: MembershipRole;
    ipAddress?: string;
    requestId?: string;
};


// Peso de cada papel, para comparar hierarquia
export const ROLE_RANK: Record<MembershipRole, number> =  {
    OWNER: 4,
    ADMIN: 3,
    MEMBER: 2,
    VIEWER: 1,
};