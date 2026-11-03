'use client';
import { useCallback, useEffect, useState } from 'react';
import { adminApi, AdminApiError } from '@/lib/admin-api';
import { faDate, faNumber, tenantStatusFa, toman } from '@/lib/api';
import { Alert, EmptyState, Spinner } from '@/components/ui';

export default function AdminTenantsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1, total: 0 });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (q) params.set('q', q);
      if (status) params.set('status', status);
      const data = await adminApi<any>(`/admin/tenants?${params}`);
      setItems(data.items);
      setMeta(data.meta);
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => { load(); }, [status]); // eslint-disable-line

  const openDetail = async (id: string) => {
    try {
      setSelected(await adminApi(`/admin/tenants/${id}`));
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'خطا در بارگذاری جزئیات');
    }
  };

  const toggleSuspend = async (t: any) => {
    const isSuspend = t.status !== 'suspended';
    if (isSuspend && !confirm(`فروشگاه «${t.storeName}» تعلیق شود؟ همهٔ کاربرانش خارج می‌شوند.`)) return;
    setActionLoading(true);
    try {
      await adminApi(`/admin/tenants/${t.id}/${isSuspend ? 'suspend' : 'activate'}`, { method: 'POST', body: '{}' });
      load(meta.page);
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'خطا در انجام عملیات');
    } finally {
      setActionLoading(false);
    }
  };

  const impersonate = async (t: any) => {
    if (!confirm(`به‌عنوان مالک «${t.storeName}» وارد شوید؟ این ورود در لاگ ثبت می‌شود.`)) return;
    try {
      const data = await adminApi<any>(`/admin/tenants/${t.id}/impersonate`, { method: 'POST', body: '{}' });
      localStorage.setItem('access_token', data.impersonationToken);
      window.open('/app/dashboard', '_blank');
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'خطا در ورود به فروشگاه');
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">فروشگاه‌ها</h1>
          <p className="mt-1 text-sm text-gray-500">مجموع: {faNumber(meta.total)} فروشگاه</p>
        </div>
      </div>

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="mb-4 flex flex-wrap gap-2">
        <input
          className="input max-w-xs"
          placeholder="جستجو در نام فروشگاه یا مالک…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load(1)}
        />
        <button onClick={() => load(1)} className="btn-secondary">جستجو</button>
        <select className="input max-w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(tenantStatusFa).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      <div className="card overflow-x-auto p-0">
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : items.length === 0 ? (
          <EmptyState message="فروشگاهی یافت نشد" />
        ) : (
          <table className="table-base">
            <thead>
              <tr><th>فروشگاه</th><th>مالک</th><th>پلن</th><th>وضعیت</th><th>ثبت‌نام</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.storeName}</td>
                  <td className="text-sm">{t.ownerName ?? '—'}</td>
                  <td className="text-xs text-gray-500">
                    {t.plan ? `${t.plan.name}${t.plan.status === 'trialing' ? ' (آزمایشی)' : ''}` : '—'}
                  </td>
                  <td>
                    <span className={`badge ${tenantStatusFa[t.status]?.color}`}>
                      {tenantStatusFa[t.status]?.label ?? t.status}
                    </span>
                  </td>
                  <td className="text-xs text-gray-400">{faDate(t.createdAt)}</td>
                  <td className="whitespace-nowrap text-left">
                    <button onClick={() => openDetail(t.id)} className="btn-ghost px-2 py-1 text-xs">جزئیات</button>
                    <button onClick={() => impersonate(t)} className="btn-ghost px-2 py-1 text-xs text-blue-600">ورود به فروشگاه</button>
                    <button
                      onClick={() => toggleSuspend(t)}
                      disabled={actionLoading}
                      className={`btn-ghost px-2 py-1 text-xs ${t.status === 'suspended' ? 'text-green-600' : 'text-red-600'}`}
                    >
                      {t.status === 'suspended' ? 'فعال‌سازی' : 'تعلیق'}
                    </button>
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

      {/* مودال جزئیات فروشگاه */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelected(null)} />
          <div className="relative max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{selected.store_name}</h2>
              <button onClick={() => setSelected(null)} className="btn-ghost">✕</button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <InfoBox label="کاربران" value={faNumber(selected._count?.users ?? 0)} />
              <InfoBox label="فاکتورها" value={faNumber(selected._count?.sale_invoices ?? 0)} />
              <InfoBox label="مشتریان" value={faNumber(selected._count?.customers ?? 0)} />
              <InfoBox label="محصولات" value={faNumber(selected._count?.products ?? 0)} />
            </div>

            <h3 className="mb-2 text-sm font-bold text-gray-700">اشتراک‌ها</h3>
            <div className="mb-4 space-y-2">
              {selected.subscriptions?.length ? selected.subscriptions.map((s: any) => (
                <div key={s.id} className="flex justify-between rounded-lg bg-gray-50 px-4 py-2.5 text-sm">
                  <span>{s.plan?.name}</span>
                  <span className="text-xs text-gray-500">
                    {tenantStatusFa[s.status]?.label ?? s.status}
                    {s.ends_at ? ` — تا ${faDate(s.ends_at)}` : ''}
                    {s.trial_ends_at ? ` — آزمایشی تا ${faDate(s.trial_ends_at)}` : ''}
                  </span>
                </div>
              )) : <p className="text-sm text-gray-400">اشتراکی نیست</p>}
            </div>

            <h3 className="mb-2 text-sm font-bold text-gray-700">آخرین پرداخت‌ها</h3>
            <div className="mb-4 space-y-2">
              {selected.payments?.length ? selected.payments.map((p: any) => (
                <div key={p.id} className="flex justify-between rounded-lg bg-gray-50 px-4 py-2.5 text-sm">
                  <span>{toman(Number(p.amount))}</span>
                  <span className={`badge ${p.status === 'paid' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                    {p.status === 'paid' ? 'موفق' : p.status}
                  </span>
                </div>
              )) : <p className="text-sm text-gray-400">پرداختی نیست</p>}
            </div>

            <h3 className="mb-2 text-sm font-bold text-gray-700">Override فیچرها</h3>
            <FeatureOverrideEditor
              tenantId={selected.id}
              overrides={selected.feature_overrides ?? []}
              onSaved={() => openDetail(selected.id)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-gray-50 p-3 text-center">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="mt-1 font-bold">{value}</div>
    </div>
  );
}

const OVERRIDABLE_FEATURES = [
  'sales.enabled', 'inventory.enabled', 'stockin.enabled', 'greenhouses.enabled', 'products.enabled',
  'allcustomers.enabled', 'credit.enabled', 'checks.enabled', 'accounting.enabled', 'reports.basic',
  'reports.advanced', 'excel_export.enabled', 'user_management.enabled', 'transport.enabled', 'cardreaders.enabled',
];

function FeatureOverrideEditor({
  tenantId,
  overrides,
  onSaved,
}: {
  tenantId: string;
  overrides: any[];
  onSaved: () => void;
}) {
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const overrideMap = Object.fromEntries(overrides.map((o: any) => [o.feature_key, o.is_enabled]));

  const toggle = (key: string) => {
    const current = pending[key] ?? overrideMap[key] ?? null;
    // چرخه: null → true → false → null (بدون override)
    const next = current === null ? true : current === true ? false : null;
    setPending((p) => {
      const copy = { ...p };
      if (next === null) delete copy[key];
      else copy[key] = next;
      return copy;
    });
  };

  const save = async () => {
    setSaving(true);
    setMsg('');
    try {
      const features = Object.entries(pending).map(([key, isEnabled]) => ({ key, isEnabled }));
      if (features.length > 0) {
        await adminApi(`/admin/tenants/${tenantId}/features`, {
          method: 'POST',
          body: JSON.stringify({ features }),
        });
      }
      setMsg('ذخیره شد');
      setPending({});
      onSaved();
    } catch {
      setMsg('خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {OVERRIDABLE_FEATURES.map((key) => {
          const state = pending[key] ?? overrideMap[key] ?? null;
          return (
            <button
              key={key}
              onClick={() => toggle(key)}
              className={`rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                state === true
                  ? 'border-green-300 bg-green-50 text-green-800'
                  : state === false
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-gray-200 text-gray-500'
              }`}
            >
              {key.replace('.enabled', '')}
              <span className="mr-1 font-bold">
                {state === true ? '✓ اجباری' : state === false ? '✗ مسدود' : '— پیش‌فرض'}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button onClick={save} disabled={saving || Object.keys(pending).length === 0} className="btn-primary text-xs">
          {saving && <Spinner className="text-white" />} ذخیره تغییرات
        </button>
        {msg && <span className="text-xs text-gray-500">{msg}</span>}
        <span className="text-xs text-gray-400">کلیک روی هر فیچر: پیش‌فرض → اجباری فعال → مسدود</span>
      </div>
    </div>
  );
}
