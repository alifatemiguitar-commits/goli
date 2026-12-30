'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError, tokenStore } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui';

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw) || pw.length >= 12) score++;
  return [
    { score: 0, label: 'خیلی ضعیف', color: 'bg-red-500' },
    { score: 1, label: 'ضعیف', color: 'bg-orange-500' },
    { score: 2, label: 'متوسط', color: 'bg-amber-500' },
    { score: 3, label: 'قوی', color: 'bg-green-500' },
    { score: 4, label: 'خیلی قوی', color: 'bg-green-600' },
  ][score];
}

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    storeName: '',
    ownerName: '',
    email: '',
    mobile: '',
    password: '',
    acceptTerms: false,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const strength = useMemo(() => passwordStrength(form.password), [form.password]);
  const passwordValid =
    form.password.length >= 8 && /[a-z]/.test(form.password) && /[A-Z]/.test(form.password) && /\d/.test(form.password);

  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const storeName = form.storeName.trim();
    const ownerName = form.ownerName.trim();
    const mobile = form.mobile.trim();
    const email = form.email.trim();

    if (storeName.length < 3) {
      setError('نام فروشگاه باید حداقل ۳ کاراکتر باشد');
      return;
    }
    if (ownerName.length < 3) {
      setError('نام مالک باید حداقل ۳ کاراکتر باشد');
      return;
    }
    if (!email && !mobile) {
      setError('حداقل یکی از ایمیل یا شماره موبایل را وارد کنید');
      return;
    }
    if (mobile && !/^09\d{9}$/.test(mobile)) {
      setError('شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد');
      return;
    }
    if (!passwordValid) {
      setError('رمز عبور باید حداقل ۸ کاراکتر و شامل حروف بزرگ، حروف کوچک و عدد باشد');
      return;
    }
    if (!form.acceptTerms) {
      setError('پذیرش قوانین استفاده الزامی است');
      return;
    }

    setLoading(true);
    try {
      const data = await api<any>('/auth/register', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          storeName,
          ownerName,
          email: email || undefined,
          mobile: mobile || undefined,
          password: form.password,
          acceptTerms: true,
        }),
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
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-50 to-gray-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="text-4xl">🌸</div>
          <h1 className="mt-3 text-2xl font-bold text-gray-900">ثبت‌نام فروشگاه</h1>
          <p className="mt-1 text-sm text-gray-500">۷ روز استفاده رایگان — بدون نیاز به کارت بانکی</p>
        </div>

        <form onSubmit={submit} className="card space-y-4">
          {error && <Alert kind="error">{error}</Alert>}

          <div>
            <label className="label">نام فروشگاه</label>
            <input className="input" value={form.storeName} onChange={(e) => set('storeName', e.target.value)} placeholder="مثلاً: گلفروشی گلستان" minLength={3} maxLength={200} required />
          </div>

          <div>
            <label className="label">نام مالک</label>
            <input className="input" value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} placeholder="نام و نام خانوادگی" minLength={3} maxLength={150} required />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">شماره موبایل</label>
              <input className="input" dir="ltr" type="tel" inputMode="numeric" pattern="09[0-9]{9}" maxLength={11} value={form.mobile} onChange={(e) => set('mobile', e.target.value)} placeholder="0912..." />
            </div>
            <div>
              <label className="label">ایمیل (اختیاری)</label>
              <input className="input" dir="ltr" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@email.com" />
            </div>
          </div>

          <div>
            <label className="label">رمز عبور</label>
            <input className="input" dir="ltr" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required autoComplete="new-password" />
            {form.password && (
              <div className="mt-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
                  <div className={`h-full transition-all ${strength.color}`} style={{ width: `${(strength.score / 4) * 100}%` }} />
                </div>
                <div className="mt-1 text-xs text-gray-500">
                  {strength.label} — حداقل ۸ کاراکتر با حروف بزرگ، کوچک و عدد
                </div>
              </div>
            )}
          </div>

          <label className="flex items-start gap-2 text-sm text-gray-600">
            <input type="checkbox" className="mt-1" checked={form.acceptTerms} onChange={(e) => set('acceptTerms', e.target.checked)} />
            <span>قوانین استفاده از سامانه را می‌پذیرم</span>
          </label>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading && <Spinner className="text-white" />}
            شروع دوره آزمایشی رایگان
          </button>

          <div className="text-center text-sm">
            <span className="text-gray-500">قبلاً ثبت‌نام کرده‌اید؟ </span>
            <Link href="/auth/login" className="text-brand-600 hover:underline">ورود</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
