export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'VALIDATION_ERROR', message, details);

export const unauthorized = (message = 'Chưa đăng nhập') =>
  new AppError(401, 'UNAUTHENTICATED', message);

export const forbidden = (message = 'Không đủ quyền') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = 'Không tìm thấy', details?: unknown) =>
  new AppError(404, 'NOT_FOUND', message, details);

export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);

export const dtkUnavailable = (message: string, details?: unknown) =>
  new AppError(502, 'DTK_UNAVAILABLE', message, details);

export const dtkResolveFailed = (message: string, details?: unknown) =>
  new AppError(422, 'DTK_RESOLVE_FAILED', message, details);
