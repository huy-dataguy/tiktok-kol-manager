import { SetMetadata } from '@nestjs/common';

export type Role = 'admin' | 'analyst' | 'viewer';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
}

export interface RequestUser {
  id: string;
  email: string;
  role: Role;
}

export const ROLE_RANK: Record<Role, number> = {
  viewer: 1,
  analyst: 2,
  admin: 3,
};

export function hasRole(user: RequestUser, required: Role[]): boolean {
  return required.some((role) => ROLE_RANK[user.role] >= ROLE_RANK[role]);
}
