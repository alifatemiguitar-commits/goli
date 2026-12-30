// هستهٔ اتصال به بک‌اند — با مدیریت توکن و refresh خودکار
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export interface ApiError {
  code: string;
  message_fa?: string;
  message?: string;
  details?: Record<string, unknown>;
}

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public error: ApiError,
  ) {
    super(error.message_fa || error.message || 'خطای ناشناخته');
    this.name = 'ApiRequestError';
  }
}

// ---------- ذخیره‌سازی توکن‌ها ----------
export const tokenStore = {
  get access() {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('access_token');
  },
  get refresh() {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('refresh_token');
  },
  set(access: string, refresh?: string) {
    localStorage.setItem('access_token', access);
    if (refresh) localStorage.setItem('refresh_token', refresh);
  },
  clear() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('current_user');
    localStorage.removeItem('current_features');
  },
  get user() {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem('current_user');
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      localStorage.removeItem('current_user');
      return null;
    }
  },
  set user(u: unknown) {
    localStorage.setItem('current_user', JSON.stringify(u));
  },
  get features(): Record<string, string> {
    if (typeof window === 'undefined') return {};
    const raw = localStorage.getItem('current_features');
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      localStorage.removeItem('current_features');
      return {};
    }
  },
  set features(f: Record<string, string>) {
    localStorage.setItem('current_features', JSON.stringify(f));
  },
};

// ---------- درخواست اصلی با refresh هم‌زمان و امن ----------
let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  const rt = tokenStore.refresh;
  if (!rt) return false;

  // خطای شبکه یا 5xx نباید کاربر را بی‌دلیل از حساب خارج کند.
  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: rt }),
  });

  if (res.status === 401 || (res.status >= 400 && res.status < 500)) {
    return false;
  }
  if (!res.ok) {
    throw new ApiRequestError(res.status, {
      code: 'AUTH_REFRESH_UNAVAILABLE',
      message_fa: 'در حال حاضر تمدید نشست ممکن نیست؛ لطفاً دوباره تلاش کنید',
    });
  }

  const json = await res.json().catch(() => null);
  const payload = json?.data ?? json;
  const tokens = payload?.tokens ?? payload;
  if (!tokens?.accessToken || !tokens?.refreshToken) {
    throw new ApiRequestError(502, {
      code: 'AUTH_REFRESH_INVALID_RESPONSE',
      message_fa: 'پاسخ سرور برای تمدید نشست معتبر نیست',
    });
  }

  tokenStore.set(tokens.accessToken, tokens.refreshToken);
  return true;
}

export async function api<T = unknown>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const { auth = true, ...init } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };
  if (auth && tokenStore.access) {
    headers['Authorization'] = `Bearer ${tokenStore.access}`;
  }

  let res = await fetch(`${API_URL}${path}`, { ...init, headers });

  if (res.status === 401 && auth) {
    let refreshed = false;

    if (tokenStore.refresh) {
      if (!refreshing) refreshing = tryRefresh();
      const currentRefresh = refreshing;
      try {
        refreshed = await currentRefresh;
      } finally {
        if (refreshing === currentRefresh) refreshing = null;
      }
    }

    if (!refreshed) {
      tokenStore.clear();
      if (typeof window !== 'undefined') window.location.href = '/auth/login';
      throw new ApiRequestError(401, {
        code: 'AUTH_UNAUTHORIZED',
        message_fa: 'نشست منقضی شده است؛ لطفاً دوباره وارد شوید',
      });
    }

    headers['Authorization'] = `Bearer ${tokenStore.access}`;
    res = await fetch(`${API_URL}${path}`, { ...init, headers });

    if (res.status === 401) {
      tokenStore.clear();
      if (typeof window !== 'undefined') window.location.href = '/auth/login';
      throw new ApiRequestError(401, {
        code: 'AUTH_UNAUTHORIZED',
        message_fa: 'نشست معتبر نیست؛ لطفاً دوباره وارد شوید',
      });
    }
  }

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    const error = json?.error ?? {
      code: 'UNKNOWN',
      message_fa: 'خطای سرور',
    };
    throw new ApiRequestError(res.status, error);
  }

  // پاسخ موفق بک‌اند: { success:true, data, message }
  return (json?.data ?? json) as T;
}

// ---------- کمک‌تابع‌های فرمت فارسی ----------
export function toman(n: number): string {
  return new Intl.NumberFormat('fa-IR').format(n) + ' تومان';
}

export function faNumber(n: number): string {
  return new Intl.NumberFormat('fa-IR').format(n);
}

export function faDate(d: string | Date): string {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(d));
}

export function todayFa(): string {
  return faDate(new Date());
}

// وضعیت‌های فارسی
export const tenantStatusFa: Record<string, { label: string; color: string }> = {
  trialing: { label: 'دوره آزمایشی', color: 'bg-amber-100 text-amber-800' },
  active: { label: 'فعال', color: 'bg-green-100 text-green-800' },
  past_due: { label: 'معوقه', color: 'bg-red-100 text-red-800' },
  suspended: { label: 'تعلیق‌شده', color: 'bg-gray-200 text-gray-700' },
  closed: { label: 'بسته‌شده', color: 'bg-gray-300 text-gray-800' },
};

export const checkStatusFa: Record<string, { label: string; color: string }> = {
  received: { label: 'دریافت‌شده', color: 'bg-blue-100 text-blue-800' },
  deposited: { label: 'واریزشده', color: 'bg-indigo-100 text-indigo-800' },
  cleared: { label: 'پاس‌شده', color: 'bg-green-100 text-green-800' },
  bounced: { label: 'برگشتی', color: 'bg-red-100 text-red-800' },
  returned: { label: 'مستردشده', color: 'bg-gray-200 text-gray-700' },
};

export const paymentMethodFa: Record<string, string> = {
  cash: 'نقدی',
  card: 'کارتخوان',
  transfer: 'کارت‌به‌کارت',
  credit: 'نسیه',
  check: 'چک',
};
