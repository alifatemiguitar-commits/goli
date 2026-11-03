'use client';
import { useEffect, useState } from 'react';
import { api, ApiRequestError, faNumber, paymentMethodFa, toman, tokenStore } from '@/lib/api';
import { Alert, PageHeader, Spinner, StatCard } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ReportsPage() {
  const features = tokenStore.features;
  const canAccounting = features['accounting.enabled'] === 'true';
  const canAdvanced = features['reports.advanced'] === 'true';

  const [tab, setTab] = useState<'daily' | 'summary' | 'products' | 'sellers'>('daily');
  const [date, setDate] = useState(todayLocal());
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(todayLocal());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [closing, setClosing] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'daily') setData(await api(`/reports/daily-accounting?date=${date}`));
      else if (tab === 'summary') setData(await api(`/reports/sales-summary?from=${from}&to=${to}`));
      else if (tab === 'products') setData(await api(`/reports/top-products?from=${from}&to=${to}&limit=10`));
      else setData(await api(`/reports/sellers?from=${from}&to=${to}`));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری گزارش');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [tab]); // eslint-disable-line

  const closeDay = async () => {
    if (!confirm(`صندوق روز ${date} بسته شود؟`)) return;
    setClosing(true);
    try {
      await api('/reports/daily-accounting/close', { method: 'POST', body: JSON.stringify({ date }) });
      load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بستن صندوق');
    } finally {
      setClosing(false);
    }
  };

  return (
    <div>
      <PageHeader title="گزارش‌ها" subtitle="تحلیل فروش و حسابداری روزانه" />

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        {canAccounting && (
          <button onClick={() => setTab('daily')} className={`btn whitespace-nowrap text-sm ${tab === 'daily' ? 'bg-white shadow-sm' : 'text-gray-500'}`}>حسابداری روزانه</button>
        )}
        <button onClick={() => setTab('summary')} className={`btn whitespace-nowrap text-sm ${tab === 'summary' ? 'bg-white shadow-sm' : 'text-gray-500'}`}>خلاصه فروش</button>
        <button onClick={() => setTab('products')} className={`btn whitespace-nowrap text-sm ${tab === 'products' ? 'bg-white shadow-sm' : 'text-gray-500'}`}>پرفروش‌ترین‌ها</button>
        {canAdvanced && (
          <button onClick={() => setTab('sellers')} className={`btn whitespace-nowrap text-sm ${tab === 'sellers' ? 'bg-white shadow-sm' : 'text-gray-500'}`}>فروشنده‌ها</button>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-2">
        {tab === 'daily' ? (
          <div>
            <label className="label">تاریخ</label>
            <input className="input" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        ) : (
          <>
            <div>
              <label className="label">از تاریخ</label>
              <input className="input" type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="label">تا تاریخ</label>
              <input className="input" type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </>
        )}
        <button onClick={load} className="btn-primary">نمایش گزارش</button>
      </div>

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {loading && <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>}

      {!loading && data && tab === 'daily' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="فروش روز" value={toman(data.sales.total)} hint={`${faNumber(data.sales.invoiceCount)} فاکتور`} />
            <StatCard label="تخفیف روز" value={toman(data.sales.discount)} />
            <StatCard label="دریافت نسیه" value={toman(data.creditReceivedTotal)} />
            <StatCard label="جریان نقد خالص" value={toman(data.netCashFlow)} hint="نقد + کارتی + نسیه دریافتی − کرایه" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="card">
              <h2 className="mb-3 font-bold">به تفکیک روش پرداخت</h2>
              <div className="space-y-2">
                {Object.entries(data.sales.byMethod).length === 0 && <p className="text-sm text-gray-400">فروشی در این روز نیست</p>}
                {Object.entries(data.sales.byMethod).map(([m, v]: [string, any]) => (
                  <div key={m} className="flex justify-between rounded-lg bg-gray-50 px-4 py-2.5 text-sm">
                    <span>{paymentMethodFa[m] ?? m}</span>
                    <span className="font-semibold">{toman(v.total)}</span>
                  </div>
                ))}
                <div className="flex justify-between rounded-lg bg-gray-100 px-4 py-2.5 text-sm">
                  <span>کرایه حمل</span>
                  <span className="font-semibold text-red-600">{toman(data.transportTotal)}</span>
                </div>
              </div>
            </div>

            <div className="card">
              <h2 className="mb-3 font-bold">بستن صندوق</h2>
              {data.isClosed ? (
                <Alert kind="success">صندوق این روز بسته شده است.</Alert>
              ) : (
                <>
                  <p className="mb-4 text-sm leading-6 text-gray-500">
                    با بستن صندوق، تجمیع مالی این روز ثبت قطعی می‌شود و در گزارش‌های بعدی به‌عنوان روز بسته‌شده علامت می‌خورد.
                  </p>
                  <button onClick={closeDay} disabled={closing} className="btn-primary w-full">
                    {closing && <Spinner className="text-white" />} بستن صندوق روز
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && data && tab === 'summary' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="فروش کل بازه" value={toman(data.totalSales)} />
            <StatCard label="تعداد فاکتور" value={faNumber(data.invoiceCount)} />
            <StatCard label="جمع تخفیف" value={toman(data.totalDiscount)} />
          </div>
          <div className="card overflow-x-auto p-0">
            <table className="table-base">
              <thead><tr><th>روز</th><th>فاکتور</th><th>فروش</th></tr></thead>
              <tbody>
                {data.byDay.map((d: any) => (
                  <tr key={d.day}>
                    <td>{new Date(d.day).toLocaleDateString('fa-IR')}</td>
                    <td>{faNumber(d.invoiceCount)}</td>
                    <td className="font-semibold">{toman(d.total)}</td>
                  </tr>
                ))}
                {data.byDay.length === 0 && <tr><td colSpan={3} className="py-8 text-center text-gray-400">در این بازه فروشی نیست</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && data && tab === 'products' && Array.isArray(data) && (
        <div className="card overflow-x-auto p-0">
          <table className="table-base">
            <thead><tr><th>#</th><th>محصول</th><th>تعداد فروش</th><th>درآمد</th></tr></thead>
            <tbody>
              {data.map((p: any, i: number) => (
                <tr key={p.productId}>
                  <td className="text-gray-400">{faNumber(i + 1)}</td>
                  <td className="font-medium">{p.name}</td>
                  <td>{faNumber(p.qty)} {p.unit}</td>
                  <td className="font-semibold text-brand-700">{toman(p.revenue)}</td>
                </tr>
              ))}
              {data.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-gray-400">داده‌ای نیست</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {!loading && data && tab === 'sellers' && Array.isArray(data) && (
        <div className="card overflow-x-auto p-0">
          <table className="table-base">
            <thead><tr><th>فروشنده</th><th>تعداد فاکتور</th><th>فروش کل</th></tr></thead>
            <tbody>
              {data.map((s: any) => (
                <tr key={s.sellerId}>
                  <td className="font-medium">{s.sellerName}</td>
                  <td>{faNumber(s.invoiceCount)}</td>
                  <td className="font-semibold text-brand-700">{toman(s.total)}</td>
                </tr>
              ))}
              {data.length === 0 && <tr><td colSpan={3} className="py-8 text-center text-gray-400">داده‌ای نیست</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
