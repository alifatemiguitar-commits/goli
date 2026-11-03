'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, faNumber, toman, tenantStatusFa } from '@/lib/api';
import { Alert, PageHeader, StatCard } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function DashboardPage() {
  const [report, setReport] = useState<any>(null);
  const [subscription, setSubscription] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const date = todayLocal();
    api<any>(`/reports/daily-accounting?date=${date}`)
      .then(setReport)
      .catch(() => setReport(null));
    api<any>('/subscriptions/current')
      .then(setSubscription)
      .catch((e) => setError(e?.error?.message_fa ?? ''));
  }, []);

  const daysLeft = (() => {
    const end = subscription?.trialEndsAt ?? subscription?.endsAt;
    if (!end) return null;
    return Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86400000));
  })();

  const isTrialing = subscription?.status === 'trialing';

  return (
    <div>
      <PageHeader title="داشبورد" subtitle="خلاصه وضعیت امروز فروشگاه" />

      {subscription && (
        <div className="mb-6">
          {isTrialing && daysLeft !== null && daysLeft > 0 && (
            <Alert kind="warn">
              دورهٔ آزمایشی شما <b>{faNumber(daysLeft)} روز</b> دیگر به پایان می‌رسد.{' '}
              <Link href="/app/billing" className="font-medium underline">انتخاب پلن</Link>
            </Alert>
          )}
          {(daysLeft === 0 || subscription.status === 'past_due' || subscription.status === 'expired') && (
            <Alert kind="error">
              دورهٔ استفاده شما به پایان رسیده است. برای ادامه،{' '}
              <Link href="/app/billing" className="font-medium underline">پلن خود را تمدید کنید</Link>.
            </Alert>
          )}
        </div>
      )}
      {error && <div className="mb-6"><Alert kind="error">{error}</Alert></div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="فروش امروز" value={toman(report?.sales?.total ?? 0)} hint={`${faNumber(report?.sales?.invoiceCount ?? 0)} فاکتور`} />
        <StatCard label="دریافت نقدی + کارتی امروز" value={toman((report?.sales?.byMethod?.cash?.total ?? 0) + (report?.sales?.byMethod?.card?.total ?? 0) + (report?.sales?.byMethod?.transfer?.total ?? 0))} />
        <StatCard label="دریافت نسیهٔ امروز" value={toman(report?.creditReceivedTotal ?? 0)} />
        <StatCard label="کرایه حمل امروز" value={toman(report?.transportTotal ?? 0)} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-4 font-bold">فروش امروز به تفکیک روش پرداخت</h2>
          {report && Object.keys(report.sales?.byMethod ?? {}).length > 0 ? (
            <div className="space-y-2">
              {Object.entries(report.sales.byMethod).map(([m, v]: [string, any]) => (
                <div key={m} className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-2.5 text-sm">
                  <span className="text-gray-600">{{ cash: 'نقدی', card: 'کارتخوان', transfer: 'کارت‌به‌کارت', credit: 'نسیه', check: 'چک' }[m as string] ?? m}</span>
                  <span className="font-semibold">{toman(v.total)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-gray-400">امروز هنوز فروشی ثبت نشده است</p>
          )}
        </div>

        <div className="card">
          <h2 className="mb-4 font-bold">وضعیت اشتراک</h2>
          {subscription ? (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">پلن فعلی</span>
                <span className="font-semibold">{subscription.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">وضعیت</span>
                <span className={`badge ${tenantStatusFa[subscription.status]?.color ?? 'bg-gray-100'}`}>
                  {tenantStatusFa[subscription.status]?.label ?? subscription.status}
                </span>
              </div>
              {daysLeft !== null && (
                <div className="flex justify-between">
                  <span className="text-gray-500">روزهای باقی‌مانده</span>
                  <span className="font-semibold">{faNumber(daysLeft)} روز</span>
                </div>
              )}
              <Link href="/app/billing" className="btn-secondary mt-2 w-full">مدیریت اشتراک</Link>
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-gray-400">در حال بارگذاری…</p>
          )}
        </div>
      </div>
    </div>
  );
}
