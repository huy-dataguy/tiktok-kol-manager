import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RequestUser } from './auth';
import { unauthorized } from './errors';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestUser => {
    const request = context.switchToHttp().getRequest<{ user?: RequestUser }>();
    if (!request.user) throw unauthorized();
    return request.user;
  },
);
