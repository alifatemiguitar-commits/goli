'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, faNumber, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

const customerTypeFa: Record<string, string> = { cash: 'نقدی', credit: 'نسیه‌ای', mixed: 'ترکیبی' };

export default function CustomersPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [q, setQ] = useState('');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: '', phone: '', customerType: 'cash', creditLimit: '' });
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<any>(null);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (q) params.set('q', q);
      if (onlyDebtors) params.set('onlyDebtors', 'true');
      const data = await api<any>(`/customers?${params}`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, [q, onlyDebtors]);

  useEffect(() => { load(); }, [onlyDebtors]); // eslint-disable-line

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = {
        name: form.name,
        phone: form.phone || undefined,
        customerType: form.customerType,
        creditLimit: Number(form.creditLimit) || 0,
      };
      if (editing) {
        await api(`/customers/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      } else {
        await api('/customers', { method: 'POST', body: JSON.stringify(body) });
      }
      setShowForm(false);
      load(meta.page);
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: string) => {
    try {
      setDetail(await api(`/customers/${id}`));
    } catch { /* silent */ }
  };

  return (
    <div>
      <PageHeader
        title="مشتریان"
        subtitle="فهرست خریداران و بدهی‌هایشان"
        actions={<button onClick={() => { setEditing(null); setForm({ name: '', phone: '', customerType: 'cash', creditLimit: '' }); setShowForm(true); }} className="btn-primary">+ مشتری جدید</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" placeholder="جستجو نام یا تلفن…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(1)} />
        <button onClick={() => load(1)} className="btn-secondary">جستجو</button>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={onlyDebtors} onChange={(e) => setOnlyDebtors(e.target.checked)} />
          فقط بدهکاران
        </label>
      </div>

      {showForm && (
        <form onSubmit={save} className="card mb-6 space-y-4">
          <h2 className="font-bold">{editing ? 'ویرایش مشتری' : 'مشتری جدید'}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="label">نام *</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="label">تلفن</label>
              <input className="input" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="label">نوع</label>
              <select className="input" value={form.customerType} onChange={(e) => setForm({ ...form, customerType: e.target.value })}>
                {Object.entries(customerTypeFa).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="label">سقف اعتبار (تومان)</label>
              <input className="input" dir="ltr" type="number" min="0" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} placeholder="0 = بدون سقف" />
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
          <EmptyState message="مشتری‌ای یافت نشد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>نام</th><th>تلفن</th><th>نوع</th><th>بدهی</th><th>سقف اعتبار</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.name}</td>
                  <td dir="ltr" className="text-right">{c.phone ?? '—'}</td>
                  <td><span className="badge bg-gray-100 text-gray-700">{customerTypeFa[c.customerType]}</span></td>
                  <td>
                    {c.debtAmount > 0 ? (
                      <span className="font-semibold text-red-600">{toman(c.debtAmount)}</span>
                    ) : (
                      <span className="text-green-600">تسویه</span>
                    )}
                  </td>
                  <td>{c.creditLimit > 0 ? toman(c.creditLimit) : 'بدون سقف'}</td>
                  <td className="whitespace-nowrap text-left">
                    <button onClick={() => openDetail(c.id)} className="btn-ghost px-2 py-1 text-xs">سوابق</button>
                    <button onClick={() => { setEditing(c); setForm({ name: c.name, phone: c.phone ?? '', customerType: c.customerType, creditLimit: String(c.creditLimit) }); setShowForm(true); }} className="btn-ghost px-2 py-1 text-xs">ویرایش</button>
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

      {/* مودال سوابق مشتری */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDetail(null)} />
          <div className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{detail.name}</h2>
              <button onClick={() => setDetail(null)} className="btn-ghost">✕</button>
            </div>
            <div className="mb-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-gray-50 p-3">
                <div className="text-gray-500">بدهی فعلی</div>
                <div className={`mt-1 text-lg font-bold ${Number(detail.balance?.debt_amount) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {toman(Number(detail.balance?.debt_amount ?? 0))}
                </div>
              </div>
              <div className="rounded-lg bg-gray-50 p-3">
                <div className="text-gray-500">سقف اعتبار</div>
                <div className="mt-1 text-lg font-bold">{Number(detail.credit_limit) > 0 ? toman(Number(detail.credit_limit)) : 'بدون سقف'}</div>
              </div>
            </div>

            <h3 className="mb-2 text-sm font-bold text-gray-700">آخرین فاکتورها</h3>
            {detail.sale_invoices?.length ? (
              <table className="table-base mb-4">
                <thead><tr><th>شماره</th><th>تاریخ</th><th>مبلغ</th></tr></thead>
                <tbody>
                  {detail.sale_invoices.map((inv: any) => (
                    <tr key={inv.id}>
                      <td dir="ltr" className="font-mono text-xs">{inv.invoice_no}</td>
                      <td>{new Date(inv.invoice_date).toLocaleDateString('fa-IR')}</td>
                      <td>{toman(Number(inv.total_amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="mb-4 text-sm text-gray-400">فاکتوری ثبت نشده</p>}

            <h3 className="mb-2 text-sm font-bold text-gray-700">آخرین دریافت‌های نسیه</h3>
            {detail.credit_payments?.length ? (
              <table className="table-base">
                <thead><tr><th>تاریخ</th><th>مبلغ</th><th>روش</th></tr></thead>
                <tbody>
                  {detail.credit_payments.map((p: any) => (
                    <tr key={p.id}>
                      <td>{new Date(p.payment_date).toLocaleDateString('fa-IR')}</td>
                      <td>{toman(Number(p.amount))}</td>
                      <td>{{ cash: 'نقدی', card: 'کارتخوان', transfer: 'کارت‌به‌کارت', check: 'چک' }[p.payment_method as string]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-sm text-gray-400">دریافتی ثبت نشده</p>}
          </div>
        </div>
      )}
    </div>
  );
}
