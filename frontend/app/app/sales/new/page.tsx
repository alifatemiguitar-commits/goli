'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError, paymentMethodFa, toman } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface SaleRow { productId: string; qty: string; unitPrice: string }
interface PayRow { paymentMethod: string; amount: string }

export default function NewSalePage() {
  const router = useRouter();
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [inventory, setInventory] = useState<Record<string, number>>({});

  const [customerId, setCustomerId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayLocal());
  const [discount, setDiscount] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<SaleRow[]>([{ productId: '', qty: '', unitPrice: '' }]);
  const [payments, setPayments] = useState<PayRow[]>([{ paymentMethod: 'cash', amount: '' }]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<any>('/products?pageSize=200&isActive=true').then((d) => setProducts(d.items)).catch(() => {});
    api<any>('/customers?pageSize=200').then((d) => setCustomers(d.items)).catch(() => {});
    api<any>('/inventory?pageSize=500').then((d) => {
      const map: Record<string, number> = {};
      for (const r of d.items) map[r.product.id] = (map[r.product.id] ?? 0) + r.qtyOnHand;
      setInventory(map);
    }).catch(() => {});
  }, []);

  const subtotal = useMemo(
    () => rows.reduce((acc, r) => acc + (Number(r.qty) || 0) * (Number(r.unitPrice) || 0), 0),
    [rows],
  );
  const total = Math.max(0, subtotal - (Number(discount) || 0));
  const paidTotal = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const hasCredit = payments.some((p) => p.paymentMethod === 'credit' && Number(p.amount) > 0);
  const diff = total - paidTotal;

  const setRow = (i: number, k: keyof SaleRow, v: string) =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
  const setPay = (i: number, k: keyof PayRow, v: string) =>
    setPayments((ps) => ps.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)));

  // وقتی مبلغ کل تغییر می‌کند و فقط یک روش پرداخت داریم، مبلغ را خودکار پر کن
  useEffect(() => {
    if (payments.length === 1 && total > 0) {
      setPayments((ps) => [{ ...ps[0], amount: String(total) }]);
    }
  }, [total]); // eslint-disable-line

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const validRows = rows.filter((r) => r.productId && Number(r.qty) > 0 && Number(r.unitPrice) >= 0);
    if (validRows.length === 0) { setError('حداقل یک قلم فروش معتبر وارد کنید'); return; }
    if (total <= 0) { setError('مبلغ فاکتور باید بیشتر از صفر باشد'); return; }

    const validPays = payments.filter((p) => Number(p.amount) > 0);
    if (validPays.length === 0) { setError('روش پرداخت را وارد کنید'); return; }
    if (diff !== 0) {
      setError(`مجموع پرداخت‌ها (${toman(paidTotal)}) با مبلغ فاکتور (${toman(total)}) برابر نیست`);
      return;
    }
    if (hasCredit && !customerId) {
      setError('برای فروش نسیه باید مشتری انتخاب شود');
      return;
    }

    setLoading(true);
    try {
      await api('/sale-invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customerId || undefined,
          invoiceDate,
          discountAmount: Number(discount) || 0,
          notes: notes || undefined,
          items: validRows.map((r) => ({ productId: r.productId, qty: Number(r.qty), unitPrice: Number(r.unitPrice) })),
          payments: validPays.map((p) => ({ paymentMethod: p.paymentMethod, amount: Number(p.amount) })),
        }),
      });
      router.replace('/app/sales');
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت فاکتور');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-xl font-bold">ثبت فاکتور فروش</h1>

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <form onSubmit={submit} className="space-y-6">
        {/* اطلاعات کلی */}
        <div className="card grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="label">مشتری {hasCredit && <span className="text-red-500">*</span>}</label>
            <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">فروش نقدی (بدون مشتری)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.debtAmount > 0 ? `(بدهی: ${toman(c.debtAmount)})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">تاریخ فاکتور</label>
            <input className="input" type="date" dir="ltr" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} required />
          </div>
          <div>
            <label className="label">توضیح</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        {/* اقلام */}
        <div className="card space-y-3">
          <h2 className="font-bold">اقلام فروش</h2>
          {rows.map((row, i) => (
            <div key={i} className="grid grid-cols-12 items-end gap-2">
              <div className="col-span-12 sm:col-span-5">
                <select className="input" value={row.productId} onChange={(e) => setRow(i, 'productId', e.target.value)} required>
                  <option value="">محصول…</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit}){inventory[p.id] !== undefined ? ` — موجودی: ${inventory[p.id]}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-4 sm:col-span-2">
                <input className="input" dir="ltr" type="number" min="0.001" step="any" placeholder="تعداد" value={row.qty} onChange={(e) => setRow(i, 'qty', e.target.value)} required />
              </div>
              <div className="col-span-6 sm:col-span-3">
                <input className="input" dir="ltr" type="number" min="0" placeholder="قیمت واحد (تومان)" value={row.unitPrice} onChange={(e) => setRow(i, 'unitPrice', e.target.value)} required />
              </div>
              <div className="col-span-2 text-left text-xs text-gray-500">
                {rows.length > 1 && <button type="button" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} className="btn-ghost text-red-500">✕</button>}
                <div dir="ltr">{toman((Number(row.qty) || 0) * (Number(row.unitPrice) || 0))}</div>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setRows((rs) => [...rs, { productId: '', qty: '', unitPrice: '' }])} className="btn-secondary text-xs">+ افزودن قلم</button>
        </div>

        {/* تخفیف و پرداخت */}
        <div className="card grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-bold">پرداخت</h2>
            {payments.map((p, i) => (
              <div key={i} className="flex items-end gap-2">
                <select className="input flex-1" value={p.paymentMethod} onChange={(e) => setPay(i, 'paymentMethod', e.target.value)}>
                  {Object.entries(paymentMethodFa).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input className="input flex-1" dir="ltr" type="number" min="0" placeholder="مبلغ" value={p.amount} onChange={(e) => setPay(i, 'amount', e.target.value)} />
                {payments.length > 1 && (
                  <button type="button" onClick={() => setPayments((ps) => ps.filter((_, idx) => idx !== i))} className="btn-ghost text-red-500">✕</button>
                )}
              </div>
            ))}
            <button type="button" onClick={() => setPayments((ps) => [...ps, { paymentMethod: 'card', amount: '' }])} className="btn-secondary text-xs">+ افزودن روش پرداخت</button>
            <p className="text-xs text-gray-400">می‌توانید مبلغ را بین چند روش تقسیم کنید (مثلاً بخشی نقد، بخشی نسیه)</p>
          </div>

          <div className="space-y-3 rounded-lg bg-gray-50 p-4">
            <div className="flex justify-between text-sm"><span className="text-gray-500">جمع اقلام</span><b>{toman(subtotal)}</b></div>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-gray-500">تخفیف</span>
              <input className="input max-w-40" dir="ltr" type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-3 text-base"><span>مبلغ نهایی</span><b className="text-brand-700">{toman(total)}</b></div>
            <div className={`flex justify-between text-sm ${diff === 0 ? 'text-green-600' : 'text-red-600'}`}>
              <span>مجموع پرداخت‌ها</span><b>{toman(paidTotal)}</b>
            </div>
            {diff !== 0 && <div className="text-xs text-red-500">اختلاف: {toman(Math.abs(diff))} {diff > 0 ? 'کم است' : 'زیاد است'}</div>}
          </div>
        </div>

        <div className="flex gap-2">
          <button type="submit" disabled={loading || diff !== 0 || total <= 0} className="btn-primary px-8">
            {loading && <Spinner className="text-white" />} ثبت فاکتور
          </button>
          <button type="button" onClick={() => router.back()} className="btn-secondary">انصراف</button>
        </div>
      </form>
    </div>
  );
}
