'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faDate, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CreditPaymentsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [debtors, setDebtors] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ customerId: '', amount: '', paymentDate: todayLocal(), paymentMethod: 'cash', notes: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const data = await api<any>(`/credit-payments?page=${page}&pageSize=20`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    api<any>('/customers?pageSize=200&onlyDebtors=true').then((d) => setDebtors(d.items)).catch(() => {});
  }, [load]);

  const selectedCustomer = debtors.find((c) => c.id === form.customerId);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.customerId) { setError('مشتری را انتخاب کنید'); return; }
    if (selectedCustomer && Number(form.amount) > selectedCustomer.debtAmount) {
      setError(`مبلغ از بدهی مشتری (${toman(selectedCustomer.debtAmount)}) بیشتر است`);
      return;
    }
    setSaving(true);
    try {
      await api('/credit-payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: form.customerId,
          amount: Number(form.amount),
          paymentDate: form.paymentDate,
          paymentMethod: form.paymentMethod,
          notes: form.notes || undefined,
        }),
      });
      setSuccess('دریافت نسیه ثبت شد و بدهی مشتری کم شد');
      setShowForm(false);
      setForm({ customerId: '', amount: '', paymentDate: todayLocal(), paymentMethod: 'cash', notes: '' });
      load(1);
      api<any>('/customers?pageSize=200&onlyDebtors=true').then((d) => setDebtors(d.items)).catch(() => {});
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="دریافت نسیه"
        subtitle="ثبت تسویهٔ بدهی مشتریان"
        actions={<button onClick={() => setShowForm(!showForm)} className="btn-primary">+ ثبت دریافت</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert kind="success">{success}</Alert></div>}

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">دریافت جدید از مشتری بدهکار</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="label">مشتری *</label>
              <select className="input" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} required>
                <option value="">انتخاب کنید…</option>
                {debtors.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} — بدهی: {toman(c.debtAmount)}</option>
                ))}
              </select>
              {selectedCustomer && (
                <button type="button" onClick={() => setForm({ ...form, amount: String(selectedCustomer.debtAmount) })} className="mt-1 text-xs text-brand-600 hover:underline">
                  تسویهٔ کامل ({toman(selectedCustomer.debtAmount)})
                </button>
              )}
            </div>
            <div>
              <label className="label">مبلغ (تومان) *</label>
              <input className="input" dir="ltr" type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </div>
            <div>
              <label className="label">تاریخ *</label>
              <input className="input" type="date" dir="ltr" value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} required />
            </div>
            <div>
              <label className="label">روش</label>
              <select className="input" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                <option value="cash">نقدی</option>
                <option value="card">کارتخوان</option>
                <option value="transfer">کارت‌به‌کارت</option>
                <option value="check">چک</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ثبت دریافت</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="دریافتی ثبت نشده است" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>تاریخ</th><th>مشتری</th><th>مبلغ</th><th>روش</th><th>توضیح</th></tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td>{faDate(p.paymentDate)}</td>
                  <td className="font-medium">{p.customer?.name}</td>
                  <td className="font-semibold text-green-700">{toman(p.amount)}</td>
                  <td>{{ cash: 'نقدی', card: 'کارتخوان', transfer: 'کارت‌به‌کارت', check: 'چک' }[p.paymentMethod as string]}</td>
                  <td className="text-xs text-gray-500">{p.notes ?? '—'}</td>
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
