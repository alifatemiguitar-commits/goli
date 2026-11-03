'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError } from '@/lib/api';
import { adminToken } from '@/lib/admin-api';
import { Alert, Spinner } from '@/components/ui';

export default function AdminLoginPage() {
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
      const data = await api<any>('/admin/auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ login: login.trim(), password }),
      });
      adminToken.set(data.accessToken);
      router.replace('/admin/tenants'); // eslint-disable-line
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'خطا در اتصال به سرور');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-900 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-3xl">🛡️</div>
          <h1 className="mt-3 text-xl font-bold text-white">پنل مدیریت پلتفرم</h1>
          <p className="mt-1 text-xs text-gray-400">فقط مدیرکل سامانه</p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-xl bg-white p-6 shadow-xl">
          {error && <Alert kind="error">{error}</Alert>}
          <div>
            <label className="label">ایمیل یا موبایل مدیر</label>
            <input className="input" dir="ltr" value={login} onChange={(e) => setLogin(e.target.value)} required autoFocus />
          </div>
          <div>
            <label className="label">رمز عبور</label>
            <input className="input" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading && <Spinner className="text-white" />}
            ورود به پنل مدیریت
          </button>
        </form>
      </div>
    </div>
  );
}
