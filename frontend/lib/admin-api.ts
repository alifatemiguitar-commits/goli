// اتصال به API پنل مدیرکل با توکن جداگانه
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export const adminToken = {
  get: () => (typeof window === 'undefined' ? null : localStorage.getItem('admin_token')),
  set: (t: string) => localStorage.setItem('admin_token', t),
  clear: () => localStorage.removeItem('admin_token'),
};

export class AdminApiError extends Error {
  constructor(public status: number, public error: any) {
    super(error?.message_fa || error?.message || 'خطای ناشناخته');
  }
}

export async function adminApi<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const token = adminToken.get();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (res.status === 401) {
    adminToken.clear();
    if (typeof window !== 'undefined') window.location.href = '/admin/login';
    throw new AdminApiError(401, { message_fa: 'نشست مدیر منقضی شد' });
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new AdminApiError(res.status, json?.error ?? { message_fa: 'خطای سرور' });
  }
  return (json?.data ?? json) as T;
}
