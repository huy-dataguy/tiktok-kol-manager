export interface Pagination {
  page: number;
  limit: number;
  offset: number;
}

export function parsePagination(query: Record<string, unknown>, defaultLimit = 20): Pagination {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? defaultLimit) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function paged<T>(data: T[], total: number, pagination: Pagination) {
  return {
    data,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      requestId: undefined,
    },
  };
}
