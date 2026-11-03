'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faNumber, toman, tokenStore } from '@/lib/api';
import { EmptyState, PageHeader, Spinner } from '@/components/ui';

export default function InventoryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const canExport = tokenStore.features['excel_export.enabled'] === 'true';

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const [list, sum] = await Promise.all([
        api<any>(`/inventory?page=${page}&pageSize=50`),
        api<any>('/inventory/summary'),
      ]);
      setItems(list.items);
      setMeta(list.meta);
      setSummary(sum);
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const exportCsv = async () => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/inventory/export`, {
      headers: { Authorization: `Bearer ${tokenStore.access}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inventory.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageHeader
        title="موجودی انبار"
        subtitle="محاسبه خودکار: ورودی منهای فروش و خرابی"
        actions={canExport ? <button onClick={exportCsv} className="btn-secondary">⬇ خروجی اکسل</button> : undefined}
      />

      {summary && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="card">
            <div className="text-sm text-gray-500">ارزش کل انبار</div>
            <div className="mt-1 text-2xl font-bold text-brand-700">{toman(summary.totalStockValue)}</div>
          </div>
          <div className="card">
            <div className="text-sm text-gray-500">اقلام دارای موجودی</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{faNumber(summary.totalItems)}</div>
          </div>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="موجودی‌ای ثبت نشده است — ابتدا ورود گل ثبت کنید" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>محصول</th><th>گلخانه</th><th>موجودی</th><th>میانگین قیمت تمام‌شده</th><th>ارزش موجودی</th></tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className={r.qtyOnHand <= 0 ? 'opacity-50' : ''}>
                  <td className="font-medium">
                    {r.product?.name}
                    {r.product?.sku && <span className="mr-2 text-xs text-gray-400" dir="ltr">({r.product.sku})</span>}
                  </td>
                  <td>{r.greenhouse?.name ?? '—'}</td>
                  <td>
                    <span className={`font-semibold ${r.qtyOnHand < 10 ? 'text-red-600' : 'text-gray-900'}`}>
                      {faNumber(r.qtyOnHand)}
                    </span>{' '}
                    <span className="text-xs text-gray-400">{r.product?.unit}</span>
                  </td>
                  <td>{toman(r.avgCost)}</td>
                  <td>{toman(r.stockValue)}</td>
                </tr>
              ))}
            </tbody>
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
