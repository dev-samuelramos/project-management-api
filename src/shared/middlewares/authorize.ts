import { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { MembershipRole } from '../interfaces/IAuthenticatedRequest';


// Restringe a rota a determinados papéis dentro da organização.
//
// Uso: router.delete('/:id', authenticate, loadMembership, authorize('OWNER', 'ADMIN'), ctrl.remove);
//
// Importante: este middleware só LÊ req.membership. Quem preenche é um middleware do
// módulo memberships (loadMembership), que criaremos quando chegarmos nele
export function authorize(...allowedRoles: MembershipRole[]): RequestHandler {
    return (req, res, next) => {
        if (!req.user) {
            return next(AppError.unauthorized());
        }

        if (!req.membership) {
            return next(AppError.forbidden('Você não é membro desta organização'));
        }

        // Sem papéis informados = qualquer membro autenticado da organização pode
        if (allowedRoles.length > 0 && !allowedRoles.includes(req.membership.role)) {
            return next(AppError.forbidden('Seu papel não permite esta ação'));
        }

        next();
    };
}