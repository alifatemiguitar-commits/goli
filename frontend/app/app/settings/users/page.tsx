'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

const statusFa: Record<string, { label: string; color: string }> = {
  active: { label: 'فعال', color: 'bg-green-100 text-green-800' },
  disabled: { label: 'غیرفعال', color: 'bg-gray-200 text-gray-600' },
  locked: { label: 'قفل‌شده', color: 'bg-red-100 text-red-800' },
  invited: { label: 'دعوت‌شده', color: 'bg-blue-100 text-blue-800' },
};

export default function UsersSettingsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ displayName: '', email: '', mobile: '', password: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const data = await api<any>(`/users?page=${page}&pageSize=20`);
      setItems(data.items);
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
    setError('');
    setSuccess('');
    if (!form.email.trim() && !form.mobile.trim()) {
      setError('حداقل ایمیل یا موبایل کاربر را وارد کنید');
      return;
    }
    if (!(form.password.length >= 8 && /[a-z]/.test(form.password) && /[A-Z]/.test(form.password) && /\d/.test(form.password))) {
      setError('رمز کاربر باید حداقل ۸ کاراکتر با حروف بزرگ، کوچک و عدد باشد');
      return;
    }
    setSaving(true);
    try {
      await api('/users', {
        method: 'POST',
        body: JSON.stringify({
          displayName: form.displayName,
          email: form.email.trim() || undefined,
          mobile: form.mobile.trim() || undefined,
          password: form.password,
        }),
      });
      setSuccess('کاربر جدید ایجاد شد');
      setShowForm(false);
      setForm({ displayName: '', email: '', mobile: '', password: '' });
      load(meta.page);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ایجاد کاربر');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="کاربران و دسترسی"
        subtitle="افزودن فروشنده، حسابدار و سایر کاربران فروشگاه"
        actions={<button onClick={() => setShowForm(!showForm)} className="btn-primary">+ کاربر جدید</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert kind="success">{success}</Alert></div>}

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">کاربر جدید</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">نام نمایشی *</label>
              <input className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required />
            </div>
            <div>
              <label className="label">موبایل</label>
              <input className="input" dir="ltr" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
            </div>
            <div>
              <label className="label">ایمیل</label>
              <input className="input" dir="ltr" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label">رمز عبور *</label>
              <input className="input" dir="ltr" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </div>
          </div>
          <p className="text-xs text-gray-400">
            تعداد کاربران مجاز به پلن اشتراک شما بستگی دارد. اگر به سقف رسیدید، از صفحه «اشتراک و پرداخت» پلن را ارتقا دهید.
          </p>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} ایجاد کاربر</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">انصراف</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="کاربری یافت نشد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>نام</th><th>موبایل</th><th>ایمیل</th><th>نقش</th><th>وضعیت</th><th>آخرین ورود</th></tr>
            </thead>
            <tbody>
              {items.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">
                    {u.displayName}
                    {u.isOwner && <span className="mr-2 badge bg-brand-100 text-brand-700">مالک</span>}
                  </td>
                  <td dir="ltr" className="text-right">{u.mobile ?? '—'}</td>
                  <td dir="ltr" className="text-right">{u.email ?? '—'}</td>
                  <td className="text-xs text-gray-500">{u.roles?.join('، ') || '—'}</td>
                  <td><span className={`badge ${statusFa[u.status]?.color}`}>{statusFa[u.status]?.label ?? u.status}</span></td>
                  <td className="text-xs text-gray-400">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('fa-IR') : 'هرگز'}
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
