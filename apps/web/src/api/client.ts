import type { ApiEnvelope, User } from '../types';

const API_BASE = '/api';
let accessToken: string | null = null;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

async function parseEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  const text = await response.text();
  let body: ApiEnvelope<T> | null = null;
  try {
    body = text ? (JSON.parse(text) as ApiEnvelope<T>) : null;
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Phản hồi không hợp lệ');
  }

  if (!response.ok || (body && body.error)) {
    const error = body?.error;
    throw new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? 'Có lỗi xảy ra',
      error?.details,
    );
  }

  return { data: (body?.data ?? null) as T, meta: body?.meta };
}

async function requestEnvelope<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  // Fastify rejects an empty body when Content-Type is application/json.
  // Bodyless POSTs (logout, refresh) must not advertise a JSON body.
  if (init?.body != null && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && accessToken) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return requestEnvelope<T>(path, init);
    }
  }

  return parseEnvelope<T>(response);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const envelope = await requestEnvelope<T>(path, init);
  return envelope.data;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path);
}

export interface PageResult<T> {
  data: T;
  meta: { page?: number; limit?: number; total?: number };
}

export async function apiGetPage<T>(path: string): Promise<PageResult<T>> {
  const envelope = await requestEnvelope<T>(path);
  return { data: envelope.data, meta: envelope.meta ?? {} };
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) });
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) });
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' });
}

export async function login(email: string, password: string): Promise<{ accessToken: string; user: User }> {
  const result = await apiPost<{ accessToken: string; user: User }>('/auth/login', {
    email,
    password,
  });
  setAccessToken(result.accessToken);
  return result;
}

export async function refreshSession(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!response.ok) {
      setAccessToken(null);
      return false;
    }
    const body = (await response.json()) as ApiEnvelope<{ accessToken: string; user: User }>;
    if (!body.data?.accessToken) return false;
    setAccessToken(body.data.accessToken);
    return true;
  } catch {
    setAccessToken(null);
    return false;
  }
}

export async function downloadCsv(path: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let response = await fetch(`${API_BASE}${path}`, { headers, credentials: 'include' });
  if (response.status === 401 && accessToken) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        credentials: 'include',
      });
    }
  }

  if (!response.ok) {
    const text = await response.text();
    throw new ApiError(response.status, `HTTP_${response.status}`, text || 'Không tải được file');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function logout(): Promise<void> {
  try {
    await apiPost('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}
