'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

export default function ProductsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: '', sku: '', unit: 'شاخه', category: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (page = 1, query = q) => {
    setLoading(true);
    try {
      const data = await api<any>(`/products?page=${page}&pageSize=20${query ? `&q=${encodeURIComponent(query)}` : ''}`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => { load(1, ''); }, []); // eslint-disable-line

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = { name: form.name, sku: form.sku || undefined, unit: form.unit, category: form.category || undefined };
      if (editing) {
        await api(`/products/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      } else {
        await api('/products', { method: 'POST', body: JSON.stringify(body) });
      }
      setShowForm(false);
      load(meta.page);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: any) => {
    if (!confirm(`محصول «${p.name}» حذف شود؟`)) return;
    try {
      await api(`/products/${p.id}`, { method: 'DELETE' });
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در حذف');
    }
  };

  return (
    <div>
      <PageHeader
        title="محصولات"
        subtitle="انواع گل‌های قابل معامله"
        actions={<button onClick={() => { setEditing(null); setForm({ name: '', sku: '', unit: 'شاخه', category: '' }); setShowForm(true); }} className="btn-primary">+ محصول جدید</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="mb-4 flex gap-2">
        <input
          className="input max-w-xs"
          placeholder="جستجو در نام، کد یا دسته…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load(1)}
        />
        <button onClick={() => load(1)} className="btn-secondary">جستجو</button>
      </div>

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">{editing ? 'ویرایش محصول' : 'محصول جدید'}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="label">نام محصول *</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثلاً: رز هلندی" required />
            </div>
            <div>
              <label className="label">کد (SKU)</label>
              <input className="input" dir="ltr" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
            <div>
              <label className="label">واحد *</label>
              <select className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                {['شاخه', 'دسته', 'بسته', 'کارتن', 'عدد'].map((u) => <option key={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className="label">دسته‌بندی</label>
              <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="مثلاً: رز" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ذخیره</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="محصولی یافت نشد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>نام</th><th>کد</th><th>واحد</th><th>دسته</th><th>وضعیت</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">{p.name}</td>
                  <td dir="ltr" className="text-right">{p.sku ?? '—'}</td>
                  <td>{p.unit}</td>
                  <td>{p.category ?? '—'}</td>
                  <td>
                    <span className={`badge ${p.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>
                      {p.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-left">
                    <button onClick={() => { setEditing(p); setForm({ name: p.name, sku: p.sku ?? '', unit: p.unit, category: p.category ?? '' }); setShowForm(true); }} className="btn-ghost px-2 py-1 text-xs">ویرایش</button>
                    <button onClick={() => remove(p)} className="btn-ghost px-2 py-1 text-xs text-red-600">حذف</button>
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
