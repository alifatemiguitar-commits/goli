'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError, tokenStore } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api<any>('/auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ login: login.trim(), password }),
      });
      tokenStore.set(data.tokens.accessToken, data.tokens.refreshToken);
      tokenStore.user = { ...data.user, tenant: data.tenant };
      tokenStore.features = data.access?.features ?? {};
      router.replace('/app/dashboard');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'خطا در اتصال به سرور');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-50 to-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="text-4xl">🌸</div>
          <h1 className="mt-3 text-2xl font-bold text-gray-900">سامانه حسابداری گل و گیاه</h1>
          <p className="mt-1 text-sm text-gray-500">وارد حساب فروشگاه خود شوید</p>
        </div>

        <form onSubmit={submit} className="card space-y-4">
          {error && <Alert kind="error">{error}</Alert>}

          <div>
            <label className="label">ایمیل یا شماره موبایل</label>
            <input
              className="input"
              dir="ltr"
              type="text"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="09123456789 یا you@email.com"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="label">رمز عبور</label>
            <input
              className="input"
              dir="ltr"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading && <Spinner className="text-white" />}
            ورود
          </button>

          <div className="flex items-center justify-between text-sm">
            <Link href="/auth/forgot-password" className="text-brand-600 hover:underline">
              فراموشی رمز عبور
            </Link>
            <Link href="/auth/register" className="text-brand-600 hover:underline">
              ثبت‌نام فروشگاه جدید
            </Link>
          </div>
        </form>

        <p className="mt-6 text-center text-xs text-gray-400">
          با ورود به سامانه، <Link href="/pricing" className="underline">قوانین استفاده</Link> را می‌پذیرید
        </p>
      </div>
    </div>
  );
}
