'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, toman } from '@/lib/api';
import { Spinner } from '@/components/ui';

export default function PricingPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<any[]>('/plans', { auth: false })
      .then((d) => setPlans(Array.isArray(d) ? d : (d as any).items ?? []))
      .catch(() => setPlans([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-lg font-bold text-brand-700">🌸 حسابداری گل و گیاه</Link>
          <Link href="/auth/login" className="btn-secondary text-sm">ورود</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14">
        <div className="text-center">
          <h1 className="text-3xl font-black text-gray-900">تعرفه‌ها</h1>
          <p className="mt-3 text-gray-500">همهٔ پلن‌ها با ۷ روز استفادهٔ رایگان شروع می‌شوند</p>
        </div>

        {loading ? (
          <div className="mt-16 flex justify-center"><Spinner className="h-8 w-8 text-brand-600" /></div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {plans.map((p, i) => (
              <div key={p.code} className={`card relative ${i === 1 ? 'border-2 border-brand-500 shadow-lg' : ''}`}>
                {i === 1 && (
                  <span className="absolute -top-3 right-1/2 translate-x-1/2 rounded-full bg-brand-600 px-3 py-1 text-xs font-medium text-white">
                    پیشنهاد ما
                  </span>
                )}
                <h3 className="text-lg font-bold">{p.name}</h3>
                <div className="mt-4">
                  <span className="text-3xl font-black text-gray-900">{toman(p.priceAmount)}</span>
                  <span className="text-sm text-gray-400"> / {p.billingPeriod === 'yearly' ? 'سال' : 'ماه'}</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm text-gray-600">
                  {Object.entries(p.features ?? {})
                    .filter(([k, v]) => v === 'true' && k.endsWith('.enabled'))
                    .slice(0, 12)
                    .map(([k]) => (
                      <li key={k} className="flex items-center gap-2">
                        <span className="text-green-500">✓</span>
                        {featureFa(k)}
                      </li>
                    ))}
                </ul>
                <Link href="/auth/register" className={`mt-6 w-full ${i === 1 ? 'btn-primary' : 'btn-secondary'}`}>
                  شروع کنید
                </Link>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function featureFa(key: string): string {
  const map: Record<string, string> = {
    'dashboard.enabled': 'داشبورد مدیریتی',
    'greenhouses.enabled': 'مدیریت گلخانه‌ها',
    'products.enabled': 'مدیریت محصولات',
    'stockin.enabled': 'ثبت ورود گل و خرابی',
    'inventory.enabled': 'موجودی انبار خودکار',
    'sales.enabled': 'ثبت فاکتور فروش',
    'transport.enabled': 'کرایه حمل و نقل',
    'cardreaders.enabled': 'کارتخوان‌ها',
    'allcustomers.enabled': 'مدیریت مشتریان',
    'credit.enabled': 'نسیه و دریافت بدهی',
    'checks.enabled': 'مدیریت چک‌ها',
    'accounting.enabled': 'حسابداری روزانه',
    'reports.basic': 'گزارش‌های پایه',
    'reports.advanced': 'گزارش‌های پیشرفته',
    'excel_export.enabled': 'خروجی اکسل',
    'user_management.enabled': 'مدیریت کاربران',
    'custom_roles.enabled': 'نقش‌های سفارشی',
    'sms_reset.enabled': 'بازیابی رمز با پیامک',
    'audit_log_view.enabled': 'مشاهده لاگ رویدادها',
    'priority_support.enabled': 'پشتیبانی اولویت‌دار',
  };
  return map[key] ?? key;
}
