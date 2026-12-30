'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, ApiRequestError, faDate, faNumber, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

export default function FloristSalesPage() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api<any[]>('/little-store/sales');
      setSales(data);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در دریافت فاکتورهای فروش');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <PageHeader
        title="فروش گلفروشی"
        subtitle="فاکتورهای فروش کالا و خدمات گل‌آرایی"
        actions={<Link href="/app/florist-sales/new" className="btn-primary">+ فاکتور جدید</Link>}
      />
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : sales.length === 0 ? (
          <EmptyState message="هنوز فاکتور فروشی ثبت نشده است" />
        ) : (
          <table className="table-base">
            <thead><tr><th>شماره فاکتور</th><th>تاریخ</th><th>شرح</th><th>تعداد اقلام</th><th>هزینه تزئین</th><th>مبلغ نهایی</th><th>وضعیت</th></tr></thead>
            <tbody>
              {sales.map((sale) => (
                <tr key={sale.id}>
                  <td dir="ltr" className="font-mono text-xs">{sale.sale_no}</td>
                  <td>{faDate(sale.sale_date)}</td>
                  <td>{sale.description || '—'}</td>
                  <td>{faNumber(sale.items?.length ?? 0)}</td>
                  <td>{toman(Number(sale.decoration_fee ?? 0))}</td>
                  <td className="font-semibold">{toman(Number(sale.total_amount ?? 0))}</td>
                  <td>{sale.status === 'POSTED' ? 'ثبت نهایی' : sale.status === 'CANCELLED' ? 'لغوشده' : 'پیش‌نویس'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <button type="button" onClick={() => void load()} className="btn-secondary mt-4">بروزرسانی فهرست</button>
    </div>
  );
}
