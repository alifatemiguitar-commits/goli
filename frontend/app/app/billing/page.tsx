'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faDate, faNumber, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

const planFa: Record<string, string> = { basic: 'پایه', pro: 'حرفه‌ای', enterprise: 'سازمانی' };

export default function BillingPage() {
  const [subscription, setSubscription] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkingOut, setCheckingOut] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sub, pl, inv] = await Promise.all([
        api<any>('/subscriptions/current').catch(() => null),
        api<any[]>('/plans').catch(() => []),
        api<any>('/billing/invoices?pageSize=10').catch(() => ({ items: [] })),
      ]);
      setSubscription(sub);
      setPlans(Array.isArray(pl) ? pl : []);
      setInvoices(inv.items ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const checkout = async (planCode: string) => {
    setError('');
    setCheckingOut(planCode);
    try {
      const data = await api<any>('/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planCode }),
      });
      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
      } else {
        setError('خطا در اتصال به درگاه پرداخت');
      }
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در شروع پرداخت');
      setCheckingOut('');
    }
  };

  const daysLeft = (() => {
    const end = subscription?.trialEndsAt ?? subscription?.endsAt;
    if (!end) return null;
    return Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86400000));
  })();

  if (loading) return <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-brand-600" /></div>;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="اشتراک و پرداخت" subtitle="مدیریت پلن، تمدید و صورتحساب‌ها" />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      {/* وضعیت فعلی */}
      {subscription && (
        <div className="card mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm text-gray-500">پلن فعلی</div>
              <div className="mt-1 text-xl font-bold text-gray-900">{subscription.planName}</div>
              <div className="mt-1 text-xs text-gray-400">
                {subscription.status === 'trialing'
                  ? `دوره آزمایشی تا ${faDate(subscription.trialEndsAt)}`
                  : subscription.endsAt
                    ? `فعال تا ${faDate(subscription.endsAt)}`
                    : ''}
              </div>
            </div>
            <div className="text-center">
              {daysLeft !== null && (
                <>
                  <div className={`text-3xl font-black ${daysLeft <= 3 ? 'text-red-600' : 'text-brand-600'}`}>{faNumber(daysLeft)}</div>
                  <div className="text-xs text-gray-400">روز باقی‌مانده</div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* انتخاب پلن */}
      <h2 className="mb-4 font-bold text-gray-800">
        {subscription?.status === 'trialing' ? 'خرید پلن' : 'تمدید یا تغییر پلن'}
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = subscription?.planCode === p.code && subscription?.status === 'active';
          return (
            <div key={p.code} className={`card flex flex-col ${p.code === 'pro' ? 'border-2 border-brand-500' : ''}`}>
              <h3 className="font-bold">{p.name}</h3>
              <div className="mt-3">
                <span className="text-2xl font-black">{toman(p.priceAmount)}</span>
                <span className="text-xs text-gray-400"> / {p.billingPeriod === 'yearly' ? 'سال' : 'ماه'}</span>
              </div>
              <ul className="mt-4 flex-1 space-y-1.5 text-xs leading-5 text-gray-500">
                {limitLine(p.features, 'max_users', 'کاربر')}
                {limitLine(p.features, 'max_greenhouses', 'گلخانه')}
                {limitLine(p.features, 'max_monthly_invoices', 'فاکتور در ماه')}
                {p.features?.['reports.advanced'] === 'true' && <li>✓ گزارش‌های پیشرفته</li>}
                {p.features?.['custom_roles.enabled'] === 'true' && <li>✓ نقش‌های سفارشی</li>}
                {p.features?.['excel_export.enabled'] === 'true' && <li>✓ خروجی اکسل</li>}
                {p.features?.['priority_support.enabled'] === 'true' && <li>✓ پشتیبانی اولویت‌دار</li>}
              </ul>
              <button
                onClick={() => checkout(p.code)}
                disabled={!!checkingOut || isCurrent}
                className={`mt-4 w-full ${p.code === 'pro' ? 'btn-primary' : 'btn-secondary'}`}
              >
                {checkingOut === p.code ? <Spinner /> : isCurrent ? 'پلن فعلی شما' : `خرید ${planFa[p.code] ?? p.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* صورتحساب‌ها */}
      <h2 className="mb-4 mt-10 font-bold text-gray-800">صورتحساب‌های اخیر</h2>
      <div className="card overflow-x-auto p-0">
        {invoices.length === 0 ? (
          <EmptyState message="صورتحسابی وجود ندارد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>شماره</th><th>تاریخ</th><th>مبلغ</th><th>وضعیت</th><th>کد پیگیری</th></tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td dir="ltr" className="font-mono text-xs">{i.invoiceNo}</td>
                  <td>{faDate(i.createdAt)}</td>
                  <td className="font-semibold">{toman(i.amount)}</td>
                  <td>
                    <span className={`badge ${
                      i.status === 'paid' ? 'bg-green-100 text-green-800'
                      : i.status === 'pending' ? 'bg-amber-100 text-amber-800'
                      : 'bg-red-100 text-red-800'
                    }`}>
                      {{ paid: 'پرداخت‌شده', pending: 'در انتظار', failed: 'ناموفق', voided: 'باطل' }[i.status as string] ?? i.status}
                    </span>
                  </td>
                  <td dir="ltr" className="font-mono text-xs">{i.refId ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function limitLine(features: Record<string, string> | undefined, key: string, label: string) {
  const raw = features?.[key];
  if (raw === undefined) return null;
  const val = Number(raw);
  return (
    <li key={key}>
      ✓ {val < 0 ? `نامحدود ${label}` : `حداکثر ${new Intl.NumberFormat('fa-IR').format(val)} ${label}`}
    </li>
  );
}
