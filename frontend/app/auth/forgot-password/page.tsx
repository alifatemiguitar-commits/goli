'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalizedMobile = mobile.trim();
    if (!/^09\d{9}$/.test(normalizedMobile)) {
      setError('شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد');
      return;
    }
    setLoading(true);
    try {
      await api('/auth/forgot-password/sms', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ mobile: normalizedMobile }),
      });
      setDone(true);
      setTimeout(() => router.push(`/auth/reset-password?mobile=${encodeURIComponent(normalizedMobile)}`), 1500);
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
          <div className="text-4xl">🔑</div>
          <h1 className="mt-3 text-2xl font-bold text-gray-900">بازیابی رمز عبور</h1>
          <p className="mt-1 text-sm text-gray-500">کد تأیید به شماره موبایل شما پیامک می‌شود</p>
        </div>

        <form onSubmit={submit} className="card space-y-4">
          {error && <Alert kind="error">{error}</Alert>}
          {done && <Alert kind="success">کد ارسال شد؛ در حال انتقال به صفحه تعیین رمز جدید…</Alert>}

          <div>
            <label className="label">شماره موبایل</label>
            <input className="input" dir="ltr" type="tel" inputMode="numeric" pattern="09[0-9]{9}" maxLength={11} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="09123456789" required autoFocus />
          </div>

          <button type="submit" disabled={loading || done} className="btn-primary w-full">
            {loading && <Spinner className="text-white" />}
            ارسال کد تأیید
          </button>

          <div className="text-center text-sm">
            <Link href="/auth/login" className="text-brand-600 hover:underline">بازگشت به ورود</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
