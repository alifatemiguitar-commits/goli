'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, checkStatusFa, faDate, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ChecksPage() {
  const [items, setItems] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ customerId: '', amount: '', dueDate: todayLocal(), bankName: '', serialNo: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (statusFilter) params.set('status', statusFilter);
      const data = await api<any>(`/checks?${params}`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
    api<any>('/customers?pageSize=200').then((d) => setCustomers(d.items)).catch(() => {});
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/checks', {
        method: 'POST',
        body: JSON.stringify({
          customerId: form.customerId,
          amount: Number(form.amount),
          dueDate: form.dueDate,
          bankName: form.bankName || undefined,
          serialNo: form.serialNo || undefined,
        }),
      });
      setShowForm(false);
      setForm({ customerId: '', amount: '', dueDate: todayLocal(), bankName: '', serialNo: '' });
      load(1);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت چک');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (check: any, newStatus: string) => {
    try {
      await api(`/checks/${check.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: newStatus }) });
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در تغییر وضعیت');
    }
  };

  const isOverdue = (c: any) => c.status === 'received' && new Date(c.dueDate) < new Date(todayLocal());

  return (
    <div>
      <PageHeader
        title="چک‌های دریافتی"
        subtitle="پیگیری وضعیت چک‌های مشتریان"
        actions={<button onClick={() => setShowForm(!showForm)} className="btn-primary">+ ثبت چک</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        <button onClick={() => setStatusFilter('')} className={`btn whitespace-nowrap text-sm ${!statusFilter ? 'bg-white shadow-sm' : 'text-gray-500'}`}>همه</button>
        {Object.entries(checkStatusFa).map(([k, v]) => (
          <button key={k} onClick={() => setStatusFilter(k)} className={`btn whitespace-nowrap text-sm ${statusFilter === k ? 'bg-white shadow-sm' : 'text-gray-500'}`}>{v.label}</button>
        ))}
      </div>

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">ثبت چک جدید</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="label">مشتری *</label>
              <select className="input" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} required>
                <option value="">انتخاب کنید…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">مبلغ (تومان) *</label>
              <input className="input" dir="ltr" type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </div>
            <div>
              <label className="label">تاریخ سررسید *</label>
              <input className="input" type="date" dir="ltr" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} required />
            </div>
            <div>
              <label className="label">بانک</label>
              <input className="input" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
            </div>
            <div>
              <label className="label">شماره سریال</label>
              <input className="input" dir="ltr" value={form.serialNo} onChange={(e) => setForm({ ...form, serialNo: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ثبت چک</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="چکی یافت نشد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>مشتری</th><th>مبلغ</th><th>سررسید</th><th>بانک</th><th>وضعیت</th><th>تغییر وضعیت</th></tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className={isOverdue(c) ? 'bg-red-50' : ''}>
                  <td className="font-medium">{c.customer?.name}</td>
                  <td className="font-semibold">{toman(c.amount)}</td>
                  <td>
                    {faDate(c.dueDate)}
                    {isOverdue(c) && <span className="mr-1 badge bg-red-100 text-red-700">گذشته</span>}
                  </td>
                  <td className="text-xs text-gray-500">{c.bankName ?? '—'}{c.serialNo ? ` (${c.serialNo})` : ''}</td>
                  <td><span className={`badge ${checkStatusFa[c.status]?.color}`}>{checkStatusFa[c.status]?.label}</span></td>
                  <td>
                    <select
                      className="rounded border border-gray-200 px-2 py-1 text-xs"
                      value={c.status}
                      onChange={(e) => changeStatus(c, e.target.value)}
                    >
                      {Object.entries(checkStatusFa).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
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
