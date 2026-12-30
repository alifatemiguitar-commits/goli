'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui';

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mobile, setMobile] = useState(params.get('mobile') ?? '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalizedMobile = mobile.trim();
    const normalizedCode = code.trim();

    if (!/^09\d{9}$/.test(normalizedMobile)) {
      setError('شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد');
      return;
    }
    if (!/^\d{4,8}$/.test(normalizedCode)) {
      setError('کد تأیید باید بین ۴ تا ۸ رقم باشد');
      return;
    }
    if (!(newPassword.length >= 8 && /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword) && /\d/.test(newPassword))) {
      setError('رمز جدید باید حداقل ۸ کاراکتر و شامل حروف بزرگ، کوچک و عدد باشد');
      return;
    }

    setLoading(true);
    try {
      await api('/auth/reset-password/sms', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ mobile: normalizedMobile, code: normalizedCode, newPassword }),
      });
      setDone(true);
      setTimeout(() => router.replace('/auth/login'), 2000);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'خطا در اتصال به سرور');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4">
      {error && <Alert kind="error">{error}</Alert>}
      {done && <Alert kind="success">رمز عبور با موفقیت تغییر کرد؛ در حال انتقال به صفحه ورود…</Alert>}

      <div>
        <label className="label">شماره موبایل</label>
        <input
          className="input"
          dir="ltr"
          type="tel"
          inputMode="numeric"
          pattern="09[0-9]{9}"
          maxLength={11}
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          required
        />
      </div>
      <div>
        <label className="label">کد تأیید پیامکی</label>
        <input
          className="input text-center text-lg tracking-[0.5em]"
          dir="ltr"
          type="text"
          inputMode="numeric"
          pattern="[0-9]{4,8}"
          minLength={4}
          maxLength={8}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="کد پیامک‌شده"
          required
        />
        <p className="mt-1 text-xs text-gray-500">کد تأیید می‌تواند ۴ تا ۸ رقم باشد.</p>
      </div>
      <div>
        <label className="label">رمز عبور جدید</label>
        <input
          className="input"
          dir="ltr"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
      </div>

      <button type="submit" disabled={loading || done} className="btn-primary w-full">
        {loading && <Spinner className="text-white" />}
        تعیین رمز جدید
      </button>

      <div className="text-center text-sm">
        <Link href="/auth/login" className="text-brand-600 hover:underline">بازگشت به ورود</Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-50 to-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="text-4xl">🔐</div>
          <h1 className="mt-3 text-2xl font-bold text-gray-900">تعیین رمز جدید</h1>
        </div>
        <Suspense fallback={<div className="card text-center text-sm text-gray-400">در حال بارگذاری…</div>}>
          <ResetForm />
        </Suspense>
      </div>
    </div>
  );
}
