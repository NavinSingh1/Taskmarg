import { today } from './dates';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fields: Record<string, string> = {}) { super(message); }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

async function request<T>(url: string, method: Method, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, { method, headers: { 'x-today': today(), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'offline', 'The server cannot be reached. Check your connection and try again.');
  }
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* a proxy may answer with a page instead of JSON */ }
  if (res.ok) return data as T;
  const e = data as { error?: { code: string; message: string; fields?: Record<string, string> }; code?: string; message?: string } | null;
  if (e?.error) throw new ApiError(res.status, e.error.code, e.error.message, e.error.fields);
  throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? (res.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'Something went wrong on the server. Try again.'));
}

/** Calls the Taskmarg API. Failed calls throw ApiError with a message that can be shown as it is. */
export const api = {
  get: <T>(path: string) => request<T>(`/api/v1${path}`, 'GET'),
  post: <T = void>(path: string, body?: unknown) => request<T>(`/api/v1${path}`, 'POST', body),
  patch: <T = void>(path: string, body: unknown) => request<T>(`/api/v1${path}`, 'PATCH', body),
  put: <T = void>(path: string, body: unknown) => request<T>(`/api/v1${path}`, 'PUT', body),
  delete: <T = void>(path: string, body?: unknown) => request<T>(`/api/v1${path}`, 'DELETE', body),
};

const AUTH_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match an account.',
  USER_ALREADY_EXISTS: 'An account with this email already exists. Log in instead.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account with this email already exists. Log in instead.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters for the password.',
  INVALID_PASSWORD: 'Your current password is not correct.',
  INVALID_TOKEN: 'This link has expired or was already used. Ask for a new one.',
  INVALID_EMAIL: 'Enter a complete email address.',
};
async function auth<T>(path: string, body?: unknown): Promise<T> {
  try {
    return await request<T>(`/api/auth${path}`, body === undefined ? 'GET' : 'POST', body);
  } catch (e) {
    if (e instanceof ApiError && AUTH_MESSAGES[e.code]) throw new ApiError(e.status, e.code, AUTH_MESSAGES[e.code]!);
    throw e;
  }
}
export interface Session { user: { id: string; name: string; email: string } }
export const authApi = {
  session: () => auth<Session | null>('/get-session'),
  signUp: (name: string, email: string, password: string) => auth('/sign-up/email', { name, email, password }),
  logIn: (email: string, password: string) => auth('/sign-in/email', { email, password }),
  logOut: () => auth('/sign-out', {}),
  google: async (callbackURL: string) => { const { url } = await auth<{ url: string }>('/sign-in/social', { provider: 'google', callbackURL }); location.href = url; },
  askReset: (email: string) => auth('/request-password-reset', { email, redirectTo: '/reset-password' }),
  reset: (token: string, newPassword: string) => auth('/reset-password', { token, newPassword }),
  changePassword: (currentPassword: string, newPassword: string) => auth('/change-password', { currentPassword, newPassword, revokeOtherSessions: true }),
  rename: (name: string) => auth('/update-user', { name }),
};
/** Only addresses inside this site may follow a login. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : null);
