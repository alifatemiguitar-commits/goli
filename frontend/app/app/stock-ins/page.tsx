'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faDate, faNumber, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface FormItem {
  productId: string;
  qty: string;
  unitCost: string;
}

export default function StockInsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // فرم ثبت ورود
  const [showForm, setShowForm] = useState(false);
  const [greenhouses, setGreenhouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [greenhouseId, setGreenhouseId] = useState('');
  const [entryDate, setEntryDate] = useState(todayLocal());
  const [description, setDescription] = useState('');
  const [formItems, setFormItems] = useState<FormItem[]>([{ productId: '', qty: '', unitCost: '' }]);
  const [saving, setSaving] = useState(false);

  // تب خرابی
  const [tab, setTab] = useState<'stockin' | 'wastage'>('stockin');
  const [wastages, setWastages] = useState<any[]>([]);
  const [wastageForm, setWastageForm] = useState({ productId: '', qty: '', wastageDate: todayLocal(), reason: '' });

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const data = await api<any>(`/stock-ins?page=${page}&pageSize=20`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWastages = useCallback(async () => {
    try {
      const data = await api<any>('/wastages?page=1&pageSize=30');
      setWastages(data.items);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    load();
    loadWastages();
    api<any>('/greenhouses?pageSize=100&status=active').then((d) => setGreenhouses(d.items)).catch(() => {});
    api<any>('/products?pageSize=200&isActive=true').then((d) => setProducts(d.items)).catch(() => {});
  }, [load, loadWastages]);

  const addRow = () => setFormItems((rows) => [...rows, { productId: '', qty: '', unitCost: '' }]);
  const removeRow = (i: number) => setFormItems((rows) => rows.filter((_, idx) => idx !== i));
  const setRow = (i: number, k: keyof FormItem, v: string) =>
    setFormItems((rows) => rows.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));

  const totalCost = formItems.reduce((acc, r) => acc + (Number(r.qty) || 0) * (Number(r.unitCost) || 0), 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!greenhouseId) { setError('گلخانه را انتخاب کنید'); return; }
    const validItems = formItems.filter((r) => r.productId && Number(r.qty) > 0);
    if (validItems.length === 0) { setError('حداقل یک قلم با محصول و تعداد معتبر وارد کنید'); return; }

    setSaving(true);
    try {
      await api('/stock-ins', {
        method: 'POST',
        body: JSON.stringify({
          greenhouseId,
          entryDate,
          description: description || undefined,
          items: validItems.map((r) => ({ productId: r.productId, qty: Number(r.qty), unitCost: Number(r.unitCost) || 0 })),
        }),
      });
      setSuccess('ورود گل ثبت شد و موجودی به‌روزرسانی شد');
      setShowForm(false);
      setFormItems([{ productId: '', qty: '', unitCost: '' }]);
      setDescription('');
      load(1);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت');
    } finally {
      setSaving(false);
    }
  };

  const saveWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api('/wastages', {
        method: 'POST',
        body: JSON.stringify({
          productId: wastageForm.productId,
          qty: Number(wastageForm.qty),
          wastageDate: wastageForm.wastageDate,
          reason: wastageForm.reason || undefined,
        }),
      });
      setSuccess('خرابی ثبت شد و از موجودی کم شد');
      setWastageForm({ productId: '', qty: '', wastageDate: todayLocal(), reason: '' });
      loadWastages();
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت خرابی');
    } finally {
      setSaving(false);
    }
  };

  const removeStockIn = async (s: any) => {
    if (!confirm('این ورود حذف شود؟ موجودی برگشت داده می‌شود.')) return;
    try {
      await api(`/stock-ins/${s.id}`, { method: 'DELETE' });
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در حذف');
    }
  };

  return (
    <div>
      <PageHeader
        title="ثبت ورود گل"
        subtitle="ورود روزانه از گلخانه‌ها — موجودی خودکار به‌روز می‌شود"
        actions={
          tab === 'stockin' ? (
            <button onClick={() => setShowForm(!showForm)} className="btn-primary">+ ثبت ورود جدید</button>
          ) : undefined
        }
      />

      <div className="mb-4 flex gap-1 rounded-lg bg-gray-100 p-1">
        <button onClick={() => setTab('stockin')} className={`btn flex-1 text-sm ${tab === 'stockin' ? 'bg-white shadow-sm' : 'text-gray-500'}`}>ورود گل</button>
        <button onClick={() => setTab('wastage')} className={`btn flex-1 text-sm ${tab === 'wastage' ? 'bg-white shadow-sm' : 'text-gray-500'}`}>خرابی</button>
      </div>

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert kind="success">{success}</Alert></div>}

      {tab === 'stockin' && (
        <>
          {showForm && (
            <form onSubmit={save} className="card mb-6 space-y-4">
              <h2 className="font-bold">ورود جدید از گلخانه</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">گلخانه *</label>
                  <select className="input" value={greenhouseId} onChange={(e) => setGreenhouseId(e.target.value)} required>
                    <option value="">انتخاب کنید…</option>
                    {greenhouses.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">تاریخ ورود *</label>
                  <input className="input" type="date" dir="ltr" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} required />
                </div>
                <div>
                  <label className="label">توضیح</label>
                  <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium text-gray-700">اقلام</div>
                {formItems.map((row, i) => (
                  <div key={i} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-12 sm:col-span-5">
                      <select className="input" value={row.productId} onChange={(e) => setRow(i, 'productId', e.target.value)} required>
                        <option value="">محصول…</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>)}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-3">
                      <input className="input" dir="ltr" type="number" min="0.001" step="any" placeholder="تعداد" value={row.qty} onChange={(e) => setRow(i, 'qty', e.target.value)} required />
                    </div>
                    <div className="col-span-6 sm:col-span-3">
                      <input className="input" dir="ltr" type="number" min="0" placeholder="قیمت خرید (تومان)" value={row.unitCost} onChange={(e) => setRow(i, 'unitCost', e.target.value)} />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      {formItems.length > 1 && (
                        <button type="button" onClick={() => removeRow(i)} className="btn-ghost text-red-500">✕</button>
                      )}
                    </div>
                  </div>
                ))}
                <button type="button" onClick={addRow} className="btn-secondary text-xs">+ افزودن قلم</button>
              </div>

              <div className="flex items-center justify-between border-t border-gray-100 pt-4">
                <div className="text-sm text-gray-600">
                  ارزش کل این ورود: <b className="text-gray-900">{toman(totalCost)}</b>
                </div>
                <div className="flex gap-2">
                  <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ثبت ورود</button>
                  <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
                </div>
              </div>
            </form>
          )}

          <div className="card overflow-x-auto p-0">
            {loading ? (
              <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
            ) : items.length === 0 ? (
              <EmptyState message="هنوز ورودی ثبت نشده است" />
            ) : (
              <table className="table-base">
                <thead>
                  <tr><th>تاریخ</th><th>گلخانه</th><th>اقلام</th><th>تعداد کل</th><th>ارزش کل</th><th></th></tr>
                </thead>
                <tbody>
                  {items.map((s) => (
                    <tr key={s.id}>
                      <td>{faDate(s.entryDate)}</td>
                      <td className="font-medium">{s.greenhouse?.name}</td>
                      <td className="text-xs text-gray-500">
                        {s.items.map((i: any) => `${i.product.name} (${faNumber(i.qty)} ${i.product.unit})`).join('، ')}
                      </td>
                      <td>{faNumber(s.totalQty)}</td>
                      <td>{toman(s.totalCost)}</td>
                      <td className="text-left">
                        <button onClick={() => removeStockIn(s)} className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {tab === 'wastage' && (
        <>
          <form onSubmit={saveWastage} className="card mb-6 space-y-4">
            <h2 className="font-bold">ثبت خرابی</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="label">محصول *</label>
                <select className="input" value={wastageForm.productId} onChange={(e) => setWastageForm({ ...wastageForm, productId: e.target.value })} required>
                  <option value="">انتخاب کنید…</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">تعداد *</label>
                <input className="input" dir="ltr" type="number" min="0.001" step="any" value={wastageForm.qty} onChange={(e) => setWastageForm({ ...wastageForm, qty: e.target.value })} required />
              </div>
              <div>
                <label className="label">تاریخ *</label>
                <input className="input" type="date" dir="ltr" value={wastageForm.wastageDate} onChange={(e) => setWastageForm({ ...wastageForm, wastageDate: e.target.value })} required />
              </div>
              <div>
                <label className="label">علت</label>
                <input className="input" value={wastageForm.reason} onChange={(e) => setWastageForm({ ...wastageForm, reason: e.target.value })} placeholder="مثلاً: پژمردگی" />
              </div>
            </div>
            <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ثبت خرابی</button>
          </form>

          <div className="card overflow-x-auto p-0">
            {wastages.length === 0 ? (
              <EmptyState message="خرابی‌ای ثبت نشده است" />
            ) : (
              <table className="table-base">
                <thead>
                  <tr><th>تاریخ</th><th>محصول</th><th>گلخانه</th><th>تعداد</th><th>علت</th></tr>
                </thead>
                <tbody>
                  {wastages.map((w) => (
                    <tr key={w.id}>
                      <td>{faDate(w.wastageDate)}</td>
                      <td className="font-medium">{w.product?.name}</td>
                      <td>{w.greenhouse?.name ?? '—'}</td>
                      <td>{faNumber(w.qty)} {w.product?.unit}</td>
                      <td>{w.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
