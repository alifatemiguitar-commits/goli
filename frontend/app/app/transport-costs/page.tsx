'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faDate, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function TransportCostsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [totals, setTotals] = useState<any>(null);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ costDate: todayLocal(), amount: '', description: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const data = await api<any>(`/transport-costs?page=${page}&pageSize=20`);
      setItems(data.items);
      setTotals(data.totals);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/transport-costs', {
        method: 'POST',
        body: JSON.stringify({
          costDate: form.costDate,
          amount: Number(form.amount),
          description: form.description || undefined,
        }),
      });
      setShowForm(false);
      setForm({ costDate: todayLocal(), amount: '', description: '' });
      load(1);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: any) => {
    if (!confirm('این رکورد کرایه حذف شود؟')) return;
    try {
      await api(`/transport-costs/${t.id}`, { method: 'DELETE' });
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در حذف');
    }
  };

  return (
    <div>
      <PageHeader
        title="کرایه حمل و نقل"
        subtitle="ثبت روزانهٔ هزینهٔ حمل"
        actions={<button onClick={() => setShowForm(!showForm)} className="btn-primary">+ ثبت کرایه</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">کرایه جدید</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">تاریخ *</label>
              <input className="input" type="date" dir="ltr" value={form.costDate} onChange={(e) => setForm({ ...form, costDate: e.target.value })} required />
            </div>
            <div>
              <label className="label">مبلغ (تومان) *</label>
              <input className="input" dir="ltr" type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </div>
            <div>
              <label className="label">توضیح</label>
              <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="مثلاً: کرایه گلخانه احمدی" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ثبت</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
          </div>
        </form>
      )}

      {totals && (
        <div className="card mb-4 flex items-center justify-between">
          <span className="text-sm text-gray-500">جمع کرایه در این فیلتر</span>
          <span className="text-lg font-bold text-gray-900">{toman(totals.amountInFilter)}</span>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="کرایه‌ای ثبت نشده است" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>تاریخ</th><th>مبلغ</th><th>توضیح</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <td>{faDate(t.costDate)}</td>
                  <td className="font-semibold">{toman(t.amount)}</td>
                  <td className="text-sm text-gray-500">{t.description ?? '—'}</td>
                  <td className="text-left">
                    <button onClick={() => remove(t)} className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</button>
                  </td>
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
