'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError, toman } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui';

type SaleRow = { productId: string; unitId: string; quantity: string; unitPrice: string; consumption: boolean };
type PayRow = { method: 'CASH' | 'CARD' | 'CREDIT'; amount: string };

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function NewFloristSalePage() {
  const router = useRouter();
  const [products, setProducts] = useState<any[]>([]);
  const [conversions, setConversions] = useState<Record<string, any[]>>({});
  const [date, setDate] = useState(todayLocal());
  const [description, setDescription] = useState('');
  const [decorationFee, setDecorationFee] = useState('');
  const [rows, setRows] = useState<SaleRow[]>([{ productId: '', unitId: '', quantity: '1', unitPrice: '', consumption: false }]);
  const [payments, setPayments] = useState<PayRow[]>([{ method: 'CASH', amount: '' }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<any[]>('/little-store/products')
      .then((data) => setProducts(data.filter((p) => p.is_active)))
      .catch((e) => setError(e instanceof ApiRequestError ? e.message : 'دریافت فهرست کالاها ناموفق بود'));
  }, []);

  const getDisplayedUnitPrice = (row: SaleRow) => {
    const product = products.find((p) => p.id === row.productId);
    if (product?.pricing_method !== 'MANUAL') return Number(row.unitPrice) || 0;
    const conversion = (conversions[row.productId] ?? []).find(
      (item) => item.from_unit_id === row.unitId && item.to_unit_id === product.base_unit_id,
    );
    const factor = conversion ? Number(conversion.conversion_factor) : 1;
    return (Number(product.manual_sale_price) || 0) * factor;
  };

  const subtotal = useMemo(() => rows.reduce((sum, row) => {
    if (row.consumption) return sum;
    return sum + (Number(row.quantity) || 0) * getDisplayedUnitPrice(row);
  }, 0) + (Number(decorationFee) || 0), [rows, decorationFee, products, conversions]);
  const total = subtotal;

  const updateRow = (index: number, patch: Partial<SaleRow>) =>
    setRows((current) => current.map((row, i) => i === index ? { ...row, ...patch } : row));
  const updatePayment = (index: number, patch: Partial<PayRow>) =>
    setPayments((current) => current.map((row, i) => i === index ? { ...row, ...patch } : row));

  const selectProduct = async (index: number, productId: string) => {
    const product = products.find((p) => p.id === productId);
    updateRow(index, {
      productId,
      unitId: product?.base_unit_id ?? '',
      unitPrice: product?.pricing_method === 'MANUAL' ? String(product.manual_sale_price ?? '') : '',
    });
    if (productId && !conversions[productId]) {
      try {
        const data = await api<any[]>(`/little-store/products/${productId}/conversions`);
        setConversions((current) => ({ ...current, [productId]: data }));
      } catch {
        setConversions((current) => ({ ...current, [productId]: [] }));
      }
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const validRows = rows.filter((r) => {
      if (!r.productId || Number(r.quantity) <= 0) return false;
      const product = products.find((p) => p.id === r.productId);
      return r.consumption || product?.pricing_method === 'MANUAL' || Number(r.unitPrice) > 0;
    });
    if (validRows.length === 0) { setError('حداقل یک قلم معتبر به فاکتور اضافه کنید.'); return; }
    for (const row of validRows) {
      const product = products.find((p) => p.id === row.productId);
      const validUnit = !!product?.base_unit_id && (
        row.unitId === product.base_unit_id ||
        (conversions[row.productId] ?? []).some((conversion) =>
          conversion.from_unit_id === row.unitId &&
          conversion.to_unit_id === product.base_unit_id &&
          conversion.is_active &&
          (row.consumption ? conversion.is_consumption_unit : conversion.is_sale_unit),
        )
      );
      if (!validUnit) {
        setError(`واحد انتخاب‌شده برای «${product?.name ?? 'کالا'}» معتبر نیست. واحد پایه یا تبدیل فعال متناسب با فروش/مصرف را انتخاب کنید.`);
        return;
      }
    }
    const validPayments = payments.length === 1 ? payments : payments.filter((p) => Number(p.amount) > 0);
    if (!validPayments.length) { setError('روش دریافت وجه را مشخص کنید.'); return; }

    setLoading(true);
    let draftSaleId: string | null = null;
    try {
      const sale = await api<any>('/little-store/sales', {
        method: 'POST',
        body: JSON.stringify({
          sale_no: `GF-${Date.now()}`,
          sale_date: date,
          description: description || undefined,
        }),
      });
      draftSaleId = sale.id;

      for (const row of validRows) {
        const product = products.find((p) => p.id === row.productId);
        if (!product?.base_unit_id || !row.unitId) throw new Error('واحد کالا مشخص نشده است.');
        await api(`/little-store/sales/${sale.id}/items`, {
          method: 'POST',
          body: JSON.stringify({
            product_id: row.productId,
            unit_id: row.unitId,
            quantity: Number(row.quantity),
            unit_price: row.consumption ? 0 : Number(row.unitPrice),
            is_consumption: row.consumption,
          }),
        });
      }

      if (Number(decorationFee) > 0) {
        await api(`/little-store/sales/${sale.id}/decoration-fee`, {
          method: 'PATCH',
          body: JSON.stringify({ amount: Number(decorationFee) }),
        });
      }

      const savedSale = await api<any>(`/little-store/sales/${sale.id}`);
      const serverTotal = Number(savedSale.total_amount ?? 0);
      if (serverTotal <= 0) throw new Error('مبلغ فاکتور توسط سرور محاسبه نشد.');
      const finalPayments = payments.length === 1
        ? [{ ...payments[0], amount: String(serverTotal) }]
        : validPayments;
      const paymentSum = finalPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      if (Math.round(paymentSum) !== Math.round(serverTotal)) {
        throw new Error(`جمع پرداخت‌ها باید با مبلغ نهایی ${toman(serverTotal)} برابر باشد.`);
      }
      const methods = new Set(finalPayments.map((p) => p.method));
      const paymentMethod = methods.size > 1 ? 'MIXED' : validPayments[0].method;
      await api(`/little-store/sales/${sale.id}/post`, {
        method: 'POST',
        body: JSON.stringify({
          payment_method: paymentMethod,
          payments: finalPayments.map((p) => ({ payment_method: p.method, amount: Number(p.amount) })),
        }),
      });
      router.replace('/app/florist-sales');
    } catch (e) {
      let cleanupMessage = '';
      if (draftSaleId) {
        try {
          await api(`/little-store/sales/${draftSaleId}/cancel`, { method: 'PATCH' });
          cleanupMessage = ' پیش‌نویس ناقص فاکتور نیز لغو شد.';
        } catch {
          cleanupMessage = ' وضعیت فاکتور را در فهرست فروش بررسی کنید؛ ممکن است ثبت نهایی انجام شده باشد.';
        }
      }
      const reason = e instanceof ApiRequestError ? e.message : e instanceof Error ? e.message : 'ثبت فاکتور کامل نشد.';
      setError(`${reason}${cleanupMessage}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div><h1 className="text-xl font-bold">فاکتور فروش گلفروشی</h1><p className="mt-1 text-sm text-gray-500">فروش کالا، مصرف لوازم تزئینی و دریافت دستمزد گل‌آرایی</p></div>
        <button type="button" onClick={() => router.push('/app/florist-sales')} className="btn-secondary">بازگشت</button>
      </div>
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <form onSubmit={submit} className="space-y-5">
        <section className="card grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className="label">تاریخ فاکتور</label><input className="input" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
          <div><label className="label">توضیحات سفارش</label><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="مثلاً دسته‌گل تولد" /></div>
        </section>

        <section className="card space-y-3">
          <h2 className="font-bold">کالاهای فروخته‌شده و اقلام مصرفی</h2>
          {rows.map((row, index) => {
            const product = products.find((p) => p.id === row.productId);
            return <div key={index} className="grid grid-cols-12 items-end gap-2 rounded-lg border border-gray-100 p-3">
              <div className="col-span-12 sm:col-span-5">
                <label className="label">کالا</label>
                <select className="input" value={row.productId} onChange={(e) => { void selectProduct(index, e.target.value); }} required>
                  <option value="">انتخاب کالا…</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="label">واحد</label>
                <select className="input" value={row.unitId} onChange={(e) => updateRow(index, { unitId: e.target.value })} required>
                  {product?.base_unit && <option value={product.base_unit_id}>{product.base_unit.name} (پایه)</option>}
                  {(conversions[row.productId] ?? []).filter((conversion) => conversion.is_active && conversion.to_unit_id === product?.base_unit_id && (row.consumption ? conversion.is_consumption_unit : conversion.is_sale_unit)).map((conversion) => (
                    <option key={conversion.id} value={conversion.from_unit_id}>{conversion.from_unit?.name ?? 'واحد تبدیل'}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label className="label">تعداد / مقدار</label>
                <input className="input" dir="ltr" type="number" min="0.001" step="0.001" value={row.quantity} onChange={(e) => updateRow(index, { quantity: e.target.value })} required />
              </div>
              <div className="col-span-6 sm:col-span-3">
                <label className="label">قیمت فروش واحد (تومان)</label>
                <input className="input" dir="ltr" type="number" min="0" value={row.unitPrice} disabled={row.consumption || product?.pricing_method === 'MANUAL'} onChange={(e) => updateRow(index, { unitPrice: e.target.value })} placeholder={row.consumption ? 'مصرفی؛ بدون مبلغ فروش' : product?.pricing_method === 'MANUAL' ? 'طبق قیمت ثبت‌شده کالا' : product?.pricing_method === 'AUTO_PROFIT' ? 'محاسبه خودکار بر اساس FIFO' : 'قیمت واحد'} />
              </div>
              <div className="col-span-12 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.consumption} onChange={(e) => updateRow(index, { consumption: e.target.checked, unitId: product?.base_unit_id ?? row.unitId })} /> مصرف در تزئین (از انبار کم شود و جداگانه فروخته نشود)</label>
                <div className="flex items-center gap-2">
                  {rows.length > 1 && <button type="button" onClick={() => setRows((current) => current.filter((_, i) => i !== index))} className="btn-ghost text-xs text-red-600">حذف</button>}
                  <span className="text-xs text-gray-500">{toman(row.consumption ? 0 : (Number(row.quantity) || 0) * getDisplayedUnitPrice(row))}</span>
                </div>
              </div>
            </div>;
          })}
          <button type="button" onClick={() => setRows((current) => [...current, { productId: '', unitId: '', quantity: '1', unitPrice: '', consumption: false }])} className="btn-secondary text-sm">+ افزودن قلم</button>
          <p className="text-xs text-gray-500">برای روبان، کاغذ، اسفنج و وسایلی که در ساخت سفارش استفاده می‌شوند، گزینه «مصرف در تزئین» را فعال کنید.</p>
        </section>

        <section className="card grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-bold">پرداخت مشتری</h2>
            {payments.map((payment, index) => <div key={index} className="flex items-end gap-2">
              <div className="flex-1"><label className="label">روش پرداخت</label><select className="input" value={payment.method} onChange={(e) => updatePayment(index, { method: e.target.value as PayRow['method'] })}>
                <option value="CASH">نقدی</option><option value="CARD">کارتخوان / کارت</option><option value="CREDIT">نسیه</option>
              </select></div>
              <div className="flex-1"><label className="label">مبلغ (تومان)</label><input className="input" dir="ltr" type="number" min="0" value={payment.amount} onChange={(e) => updatePayment(index, { amount: e.target.value })} /></div>
              {payments.length > 1 && <button type="button" onClick={() => setPayments((current) => current.filter((_, i) => i !== index))} className="btn-ghost text-red-600">حذف</button>}
            </div>)}
            <button type="button" onClick={() => setPayments((current) => [...current, { method: 'CARD', amount: '' }])} className="btn-secondary text-sm">+ افزودن روش پرداخت</button>
          </div>
          <div className="space-y-3 rounded-lg bg-gray-50 p-4">
            <div className="flex items-center justify-between text-sm"><span>جمع فروش کالاها</span><b>{toman(subtotal - (Number(decorationFee) || 0))}</b></div>
            <div><label className="label">هزینه خدمات تزئین (تومان)</label><input className="input" dir="ltr" type="number" min="0" value={decorationFee} onChange={(e) => setDecorationFee(e.target.value)} placeholder="0" /></div>
            <div className="flex justify-between border-t pt-3"><span className="font-bold">جمع تقریبی</span><b className="text-brand-700">{toman(total)}</b></div>
            <p className="text-xs text-gray-500">مبلغ نهایی کالاهایی که قیمتشان خودکار محاسبه می‌شود، هنگام ثبت از بک‌اند دریافت خواهد شد. اگر یک روش پرداخت انتخاب شود، کل مبلغ به همان روش ثبت می‌شود.</p>
          </div>
        </section>

        <div className="flex gap-2">
          <button type="submit" disabled={loading || products.length === 0 || rows.every((r) => !r.productId || Number(r.quantity) <= 0)} className="btn-primary px-8">{loading && <Spinner className="text-white" />} ثبت و نهایی‌کردن فاکتور</button>
          <button type="button" onClick={() => router.push('/app/florist-sales')} className="btn-secondary">انصراف</button>
        </div>
      </form>
    </div>
  );
}
