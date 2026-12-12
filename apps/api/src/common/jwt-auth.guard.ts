import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { FastifyRequest } from 'fastify';
import { IS_PUBLIC_KEY, JwtPayload, RequestUser } from './auth';
import { unauthorized } from './errors';

type AuthedRequest = FastifyRequest & { user?: RequestUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();

    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(header.slice(7));
      request.user = { id: payload.sub, email: payload.email, role: payload.role };
      return true;
    } catch {
      throw unauthorized('Token không hợp lệ hoặc đã hết hạn');
    }
  }
}
