'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

export default function GreenhousesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: '', contactName: '', phone: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const data = await api<any>(`/greenhouses?page=${page}&pageSize=20`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', contactName: '', phone: '' });
    setShowForm(true);
  };

  const openEdit = (g: any) => {
    setEditing(g);
    setForm({ name: g.name, contactName: g.contactName ?? '', phone: g.phone ?? '' });
    setShowForm(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api(`/greenhouses/${editing.id}`, { method: 'PATCH', body: JSON.stringify(form) });
      } else {
        await api('/greenhouses', { method: 'POST', body: JSON.stringify(form) });
      }
      setShowForm(false);
      load(meta.page);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (g: any) => {
    if (!confirm(`گلخانه «${g.name}» حذف شود؟`)) return;
    try {
      await api(`/greenhouses/${g.id}`, { method: 'DELETE' });
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در حذف');
    }
  };

  return (
    <div>
      <PageHeader
        title="گلخانه‌ها"
        subtitle="مدیریت منابع تأمین گل"
        actions={<button onClick={openCreate} className="btn-primary">+ گلخانه جدید</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">{editing ? 'ویرایش گلخانه' : 'گلخانه جدید'}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">نام گلخانه *</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="label">نام تماس</label>
              <input className="input" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
            </div>
            <div>
              <label className="label">تلفن</label>
              <input className="input" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving && <Spinner className="text-white" />} ذخیره
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="هنوز گلخانه‌ای ثبت نشده است" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>نام</th><th>تماس</th><th>تلفن</th><th>وضعیت</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((g) => (
                <tr key={g.id}>
                  <td className="font-medium">{g.name}</td>
                  <td>{g.contactName ?? '—'}</td>
                  <td dir="ltr" className="text-right">{g.phone ?? '—'}</td>
                  <td>
                    <span className={`badge ${g.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>
                      {g.status === 'active' ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-left">
                    <button onClick={() => openEdit(g)} className="btn-ghost px-2 py-1 text-xs">ویرایش</button>
                    <button onClick={() => remove(g)} className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</button>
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
            <button key={p} onClick={() => load(p)} className={`btn px-3 py-1 text-sm ${p === meta.page ? 'bg-brand-600 text-white' : 'bg-white border'}`}>
              {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
