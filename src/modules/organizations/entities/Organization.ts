import { MembershipRole } from '../../../shared/interfaces';


export type Organization = {
    id: string;
    name: string;
    slug: string;
    ownerId: string;
    createdAt: Date;
    updatedAt: Date;
};


// Organização + papel do usuário que está consultando (usado na listagem "minhas organizações")
export type OrganizationWithRole = Organization & {
  role: MembershipRole;
};