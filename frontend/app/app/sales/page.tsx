'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, ApiRequestError, faDate, faNumber, paymentMethodFa, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

export default function SalesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const data = await api<any>(`/sale-invoices?${params}`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => { load(); }, []); // eslint-disable-line

  const remove = async (inv: any) => {
    if (!confirm(`فاکتور «${inv.invoiceNo}» حذف شود؟ موجودی و بدهی برگشت داده می‌شود.`)) return;
    try {
      await api(`/sale-invoices/${inv.id}`, { method: 'DELETE' });
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در حذف فاکتور');
    }
  };

  const totalInPage = items.reduce((acc, i) => acc + i.totalAmount, 0);

  return (
    <div>
      <PageHeader
        title="فاکتورهای فروش"
        subtitle="ثبت و پیگیری فروش روزانه"
        actions={<Link href="/app/sales/new" className="btn-primary">+ فاکتور جدید</Link>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <label className="label">از تاریخ</label>
          <input className="input" type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label">تا تاریخ</label>
          <input className="input" type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button onClick={() => load(1)} className="btn-secondary">اعمال فیلتر</button>
      </div>

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="فاکتوری یافت نشد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>شماره</th><th>تاریخ</th><th>مشتری</th><th>فروشنده</th><th>اقلام</th><th>پرداخت</th><th>مبلغ</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((inv) => (
                <tr key={inv.id}>
                  <td dir="ltr" className="text-right font-mono text-xs">{inv.invoiceNo}</td>
                  <td>{faDate(inv.invoiceDate)}</td>
                  <td className="font-medium">{inv.customer?.name ?? 'نقدی'}</td>
                  <td className="text-xs text-gray-500">{inv.seller ?? '—'}</td>
                  <td>{faNumber(inv.itemCount)}</td>
                  <td className="text-xs text-gray-500">
                    {inv.payments.map((p: any, i: number) => (
                      <span key={i} className="ml-1 rounded bg-gray-100 px-1.5 py-0.5">
                        {paymentMethodFa[p.method] ?? p.method}
                      </span>
                    ))}
                  </td>
                  <td className="font-semibold">{toman(inv.totalAmount)}</td>
                  <td className="text-left">
                    <button onClick={() => remove(inv)} className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-gray-50">
                <td colSpan={6} className="px-3 py-2.5 text-sm font-medium text-gray-600">جمع این صفحه</td>
                <td className="px-3 py-2.5 font-bold text-brand-700">{toman(totalInPage)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {meta.totalPages > 1 && (
        <div className="mt-4 flex justify-center gap-2">
          {Array.from({ length: meta.totalPages }, (_, i) => i + 1).map((p) => (
            <button key={p} onClick={() => load(p)} className={`btn px-3 py-1 text-sm ${p === meta.page ? 'bg-brand-600 text-white' : 'bg-white border'}`}>{p}</button>
          ))}
        </div>
      )}
    </div>
  );
}
