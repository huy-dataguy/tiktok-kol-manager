import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasRole, ROLES_KEY, Role, RequestUser } from './auth';
import { forbidden } from './errors';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: RequestUser }>();
    if (!request.user) throw forbidden();
    if (!hasRole(request.user, roles)) throw forbidden('Bạn không có quyền thực hiện thao tác này');
    return true;
  }
}
