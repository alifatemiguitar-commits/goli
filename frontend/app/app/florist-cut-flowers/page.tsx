'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faDate, faNumber, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

type Grade = 'A' | 'B' | 'C' | 'D';
type FlowerRow = { productId: string; purchaseUnitId: string; quantity: string; unitPrice: string; grade: Grade };

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function FloristCutFlowersPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const pagePurchases = purchases.filter((purchase) => String(purchase.purchase_no ?? '').startsWith('FLOWER-'));
  const [date, setDate] = useState(todayLocal());
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState<FlowerRow[]>([{ productId: '', purchaseUnitId: '', quantity: '1', unitPrice: '', grade: 'A' }]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productData, purchaseData] = await Promise.all([
        api<any[]>('/little-store/products'),
        api<any[]>('/little-store/purchases'),
      ]);
      const eligible = productData.filter((p) => p.is_active && p.category?.name === 'گل شاخه‌بریده');
      const withConversions = await Promise.all(eligible.map(async (product) => {
        try {
          const conversions = await api<any[]>(`/little-store/products/${product.id}/conversions`);
          return { ...product, purchaseConversions: conversions.filter((conversion) => conversion.is_active && conversion.is_purchase_unit && conversion.to_unit_id === product.base_unit_id) };
        } catch {
          return { ...product, purchaseConversions: [] };
        }
      }));
      setProducts(withConversions);
      setPurchases(purchaseData);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'دریافت اطلاعات ورود گل‌ها ناموفق بود');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const updateRow = (index: number, patch: Partial<FlowerRow>) =>
    setRows((current) => current.map((row, i) => i === index ? { ...row, ...patch } : row));

  const total = rows.reduce((sum, row) => sum + (Number(row.quantity) || 0) * (Number(row.unitPrice) || 0), 0);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    const valid = rows.filter((row) => row.productId && Number(row.quantity) > 0 && Number(row.unitPrice) >= 0);
    if (!valid.length) { setError('حداقل یک گل با تعداد معتبر انتخاب کنید.'); return; }
    for (const row of valid) {
      const product = products.find((p) => p.id === row.productId);
      const validPurchaseUnit = !!product?.base_unit_id && (
        row.purchaseUnitId === product.base_unit_id ||
        (product.purchaseConversions ?? []).some((conversion: any) =>
          conversion.from_unit_id === row.purchaseUnitId &&
          conversion.to_unit_id === product.base_unit_id &&
          conversion.is_active && conversion.is_purchase_unit,
        )
      );
      if (!validPurchaseUnit) {
        setError('واحد خرید انتخاب‌شده برای یکی از گل‌ها معتبر نیست. واحد پایه یا یک تبدیل فعالِ مخصوص خرید را انتخاب کنید.');
        return;
      }
    }

    setSaving(true);
    let draftPurchaseId: string | null = null;
    try {
      const purchase = await api<any>('/little-store/purchases', {
        method: 'POST',
        body: JSON.stringify({
          purchase_no: `FLOWER-${Date.now()}`,
          purchase_date: date,
          description: description || 'خرید گل شاخه‌بریده',
        }),
      });
      draftPurchaseId = purchase.id;

      for (const row of valid) {
        const product = products.find((p) => p.id === row.productId);
        await api(`/little-store/purchases/${purchase.id}/items`, {
          method: 'POST',
          body: JSON.stringify({
            product_id: row.productId,
            purchase_unit_id: row.purchaseUnitId,
            purchase_quantity: Number(row.quantity),
            unit_purchase_price: String(Math.round(Number(row.unitPrice) || 0)),
            flower_quality_grade: row.grade,
          }),
        });
      }

      await api(`/little-store/purchases/${purchase.id}/post`, { method: 'POST' });
      setSuccess('خرید گل ثبت شد و محموله‌های جداگانه به موجودی انبار اضافه شدند.');
      setRows([{ productId: '', purchaseUnitId: '', quantity: '1', unitPrice: '', grade: 'A' }]);
      setDescription('');
      await load();
    } catch (e) {
      let cleanupMessage = '';
      if (draftPurchaseId) {
        try {
          await api(`/little-store/purchases/${draftPurchaseId}/cancel`, { method: 'PATCH' });
          cleanupMessage = ' پیش‌نویس ناقص نیز لغو شد.';
        } catch {
          cleanupMessage = ' لطفاً وضعیت خرید را در تاریخچه بررسی کنید؛ ممکن است ثبت نهایی انجام شده باشد.';
        }
      }
      const reason = e instanceof ApiRequestError ? e.message : 'ثبت خرید کامل نشد.';
      setError(`${reason}${cleanupMessage}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="ثبت ورود گل‌های شاخه‌بریده" subtitle="هر خرید به‌صورت محموله جداگانه در انبار ثبت می‌شود" />
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert kind="success">{success}</Alert></div>}

      <form onSubmit={save} className="card mb-6 space-y-4">
        <h2 className="font-bold">ثبت خرید جدید</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className="label">تاریخ ورود / خرید</label><input className="input" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
          <div><label className="label">توضیحات (اختیاری)</label><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="مثلاً خرید صبح بازار" /></div>
        </div>

        <div className="space-y-3">
          {rows.map((row, index) => (
            <div key={index} className="grid grid-cols-1 items-end gap-3 rounded-lg border border-gray-100 p-3 sm:grid-cols-12">
              <div className="sm:col-span-3"><label className="label">نام گل و رنگ</label><select className="input" value={row.productId} onChange={(e) => { const selected = products.find((product) => product.id === e.target.value); updateRow(index, { productId: e.target.value, purchaseUnitId: selected?.base_unit_id ?? '' }); }} required><option value="">انتخاب گل…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <div className="sm:col-span-3"><label className="label">واحد خرید</label><select className="input" value={row.purchaseUnitId} onChange={(e) => updateRow(index, { purchaseUnitId: e.target.value })} required><option value="">انتخاب واحد…</option>{(() => { const product = products.find((p) => p.id === row.productId); return product ? <><option value={product.base_unit_id}>{product.base_unit?.name ?? 'واحد پایه'} (پایه)</option>{(product.purchaseConversions ?? []).map((conversion: any) => <option key={conversion.id} value={conversion.from_unit_id}>{conversion.from_unit?.name ?? 'واحد خرید'} — هر {conversion.from_unit?.name ?? 'واحد'} = {conversion.conversion_factor} {product.base_unit?.name ?? 'واحد پایه'}</option>)}</> : null; })()}</select></div>
              <div className="sm:col-span-2"><label className="label">تعداد بر اساس واحد خرید</label><input className="input" dir="ltr" type="number" min="0.001" step="0.001" value={row.quantity} onChange={(e) => updateRow(index, { quantity: e.target.value })} required /></div>
              <div className="sm:col-span-2"><label className="label">قیمت خرید هر واحد انتخابی (تومان)</label><input className="input" dir="ltr" type="number" min="0" step="1" value={row.unitPrice} onChange={(e) => updateRow(index, { unitPrice: e.target.value })} required /></div>
              <div className="sm:col-span-1"><label className="label">درجه کیفیت</label><select className="input" value={row.grade} onChange={(e) => updateRow(index, { grade: e.target.value as Grade })}><option value="A">Grade A</option><option value="B">Grade B</option><option value="C">Grade C</option><option value="D">Grade D</option></select></div>
              <div className="sm:col-span-1"><button type="button" disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((_, i) => i !== index))} className="btn-ghost w-full text-red-600">حذف قلم</button></div>
            </div>
          ))}
          <button type="button" onClick={() => setRows((current) => [...current, { productId: '', purchaseUnitId: '', quantity: '1', unitPrice: '', grade: 'A' }])} className="btn-secondary text-sm">+ افزودن گل / محموله</button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
          <div className="text-sm text-gray-600">جمع خرید: <b className="text-gray-900">{toman(total)}</b></div>
          <button type="submit" disabled={saving || products.length === 0} className="btn-primary">{saving && <Spinner className="text-white" />} ثبت خرید و افزودن به انبار</button>
        </div>
        <p className="text-xs text-gray-500">فقط کالاهای فعال با دسته‌بندی «گل شاخه‌بریده» نمایش داده می‌شوند. ابتدا کالاها را در بخش محصولات انبار گلفروشی به این دسته متصل کنید. نام فروشنده و تاریخ خرابی لازم نیست.</p>
      </form>

      <div className="card overflow-x-auto p-0">
        <div className="p-4 font-bold">خریدهای ثبت‌شده گل شاخه‌بریده</div>
        {loading ? <div className="flex justify-center py-10"><Spinner className="text-brand-600" /></div> : pagePurchases.length === 0 ? <EmptyState message="هنوز خریدی ثبت نشده است" /> : (
          <table className="table-base">
            <thead><tr><th>تاریخ</th><th>شماره خرید</th><th>اقلام و کیفیت</th><th>جمع خرید</th><th>وضعیت</th></tr></thead>
            <tbody>{pagePurchases.map((purchase) => <tr key={purchase.id}>
              <td>{faDate(purchase.purchase_date)}</td>
              <td dir="ltr" className="font-mono text-xs">{purchase.purchase_no}</td>
              <td className="text-xs">{(purchase.items ?? []).map((item: any) => `${item.product?.name ?? 'گل'} — ${faNumber(item.purchase_quantity)} ${item.purchase_unit?.name ?? item.base_unit?.name ?? ''} — ${item.flower_quality_grade ? `Grade ${item.flower_quality_grade}` : 'بدون درجه'}`).join('، ') || '—'}</td>
              <td>{toman(Number(purchase.total_cost ?? 0))}</td>
              <td>{purchase.status === 'POSTED' ? 'ثبت نهایی' : purchase.status === 'CANCELED' ? 'لغوشده' : 'پیش‌نویس'}</td>
            </tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
