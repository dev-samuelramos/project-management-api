import { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError';
import { ErrorCodes } from '../../../shared/errors/ErrorCodes';
import { Actor } from '../entities/Membership';
import { MembershipRepository } from '../repositories/MembershipRepository';



const orgIdSchema = z.string().uuid();


// Descobre o papel do usuário na organização da URL (:orgId) e preenche req.membership.
// O middleware "authorize" (shared) depois só lê esse valor.
//
// Se o usuário NÃO é membro respondemos 404 (e não 403): assim não revelamos
// que aquela organização existe.
export function createLoadMembership(membershipRepository: MembershipRepository): RequestHandler {
  return async (req, _res, next) => {
    const orgId = orgIdSchema.safeParse(req.params.orgId);
    if (!orgId.success) {
      return next(AppError.badRequest('orgId inválido', ErrorCodes.VALIDATION_ERROR));
    }
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    const membership = await membershipRepository.findByOrgAndUser(orgId.data, req.user.sub);
    if (!membership) {
      return next(AppError.notFound('Organização não encontrada'));
    }

    req.membership = { organizationId: membership.organizationId, role: membership.role };
    next();
  };
}

// Monta o "Actor" (usuário + organização + papel + IP + requestId) para passar aos services.
// Só deve ser usado depois de authenticate + loadMembership.
export function getActor(req: Request): Actor {
  if (!req.user || !req.membership) throw AppError.unauthorized();

  return {
    userId: req.user.sub,
    organizationId: req.membership.organizationId,
    role: req.membership.role,
    ipAddress: req.ip,
    requestId: req.requestId,
  };
}