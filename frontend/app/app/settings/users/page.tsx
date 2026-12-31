'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

const statusFa: Record<string, { label: string; color: string }> = {
  active: { label: 'فعال', color: 'bg-green-100 text-green-800' },
  disabled: { label: 'غیرفعال', color: 'bg-gray-200 text-gray-600' },
  locked: { label: 'قفل‌شده', color: 'bg-red-100 text-red-800' },
  invited: { label: 'دعوت‌شده', color: 'bg-blue-100 text-blue-800' },
};

const permissionGroups = [
  { title: 'داشبورد و گلخانه', items: [
    ['dashboard.view', 'مشاهده داشبورد'],
    ['greenhouse.view', 'مشاهده گلخانه‌ها'],
    ['greenhouse.create', 'ایجاد گلخانه'],
    ['greenhouse.edit', 'ویرایش گلخانه'],
  ]},
  { title: 'محصولات و انبار', items: [
    ['product.view', 'مشاهده محصولات'],
    ['product.manage', 'مدیریت محصولات'],
    ['stockin.view', 'مشاهده ورود کالا'],
    ['stockin.create', 'ثبت ورود کالا'],
    ['stockin.edit', 'ویرایش ورود کالا'],
    ['wastage.manage', 'مدیریت ضایعات'],
    ['inventory.view', 'مشاهده موجودی انبار'],
  ]},
  { title: 'فروش و مشتریان', items: [
    ['sale.view', 'مشاهده فروش'],
    ['sale.create', 'ثبت فروش'],
    ['sale.edit', 'ویرایش فروش'],
    ['sale.delete', 'حذف فروش'],
    ['sale.print', 'چاپ فاکتور'],
    ['sale.scopeToday', 'محدودیت مشاهده فروش امروز'],
    ['sale.scopeOwn', 'محدودیت مشاهده فروش‌های خود'],
    ['customer.view', 'مشاهده مشتریان'],
    ['customer.manage', 'مدیریت مشتریان'],
    ['customer.viewDebt', 'مشاهده بدهی مشتریان'],
    ['creditpayment.create', 'ثبت دریافت از مشتری'],
    ['creditpayment.delete', 'حذف دریافت مشتری'],
  ]},
  { title: 'حسابداری و گزارش‌ها', items: [
    ['check.view', 'مشاهده چک‌ها'],
    ['check.manage', 'مدیریت چک‌ها'],
    ['accounting.view', 'مشاهده حسابداری'],
    ['accounting.print', 'چاپ گزارش حسابداری'],
    ['report.view', 'مشاهده گزارش‌ها'],
    ['report.export', 'خروجی گرفتن از گزارش‌ها'],
    ['report.insights', 'مشاهده تحلیل‌ها'],
    ['report.sellers', 'گزارش تفکیکی فروشندگان'],
  ]},
  { title: 'مدیریت و تنظیمات', items: [
    ['ticket.access', 'دسترسی به تیکت‌های پشتیبانی'],
    ['settings.manage', 'مدیریت تنظیمات'],
    ['settings.backup', 'مدیریت پشتیبان‌گیری'],
    ['settings.users', 'مدیریت کاربران و دسترسی‌ها'],
    ['billing.view', 'مشاهده اشتراک و پرداخت'],
    ['billing.manage', 'مدیریت اشتراک و پرداخت'],
  ]},
  { title: 'فروشندگان', items: [
    ['seller.view', 'مشاهده فروشندگان'],
    ['seller.users', 'مدیریت حساب فروشندگان'],
    ['seller.inventory.view', 'مشاهده موجودی فروشنده'],
    ['seller.price.view', 'مشاهده قیمت فروشنده'],
    ['seller.price.manage', 'مدیریت قیمت فروشنده'],
    ['seller.transfer.create', 'ثبت انتقال کالا'],
    ['seller.transfer.view', 'مشاهده انتقال کالا'],
    ['seller.transfer.send', 'ارسال کالا به فروشنده'],
    ['seller.transfer.receive', 'تأیید دریافت کالا'],
    ['seller.ledger.view', 'مشاهده دفتر حساب فروشنده'],
    ['seller.settlement.create', 'ثبت تسویه فروشنده'],
    ['seller.invoice.review', 'بررسی فاکتور فروشنده'],
    ['seller.invoice.return', 'مرجوع‌کردن فاکتور فروشنده'],
  ]},
] as const;

export default function UsersSettingsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ displayName: '', email: '', mobile: '', password: '' });
  const [saving, setSaving] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    setError('');
    try {
      const [data, sellers, representatives] = await Promise.all([
        api<any>(`/users?page=${page}&pageSize=20`),
        // حساب‌های فروشنده و نماینده فروش در مسیرهای جداگانه مدیریت می‌شوند.
        api<any[]>('/users/sellers').catch(() => []),
        api<any[]>('/sales-representatives').catch(() => []),
      ]);
      const sellerAccounts = [
        ...(Array.isArray(sellers) ? sellers : []),
        ...(Array.isArray(representatives) ? representatives : []),
      ];
      const sellerRows = sellerAccounts.map((seller) => ({
        id: seller.id,
        displayName: seller.fullName,
        mobile: seller.mobile,
        email: seller.email,
        status: seller.status,
        isOwner: false,
        roles: ['فروشنده'],
        isSeller: true,
      }));
      const regularRows = data.items ?? [];
      const regularIds = new Set(regularRows.map((user: any) => user.id));
      setItems([...regularRows, ...sellerRows.filter((seller) => !regularIds.has(seller.id))]);
      setMeta(data.meta ?? { page, totalPages: 1 });
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری کاربران');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openPermissions = async (user: any) => {
    setEditingUser(user);
    setLoadingPermissions(true);
    setError('');
    setSuccess('');
    try {
      const result = await api<{ permissionKeys: string[] }>(`/users/${user.id}/permissions`);
      setSelectedPermissions(result.permissionKeys ?? []);
    } catch (e) {
      setEditingUser(null);
      setError(e instanceof ApiRequestError ? e.message : 'خطا در دریافت دسترسی‌های کاربر');
    } finally {
      setLoadingPermissions(false);
    }
  };

  const togglePermission = (key: string) => {
    setSelectedPermissions((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  };

  const savePermissions = async () => {
    if (!editingUser) return;
    setSavingPermissions(true);
    setError('');
    setSuccess('');
    try {
      await api(`/users/${editingUser.id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ permissionKeys: selectedPermissions }),
      });
      setSuccess(`دسترسی‌های «${editingUser.displayName}» ذخیره شد`);
      setEditingUser(null);
      load(meta.page);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در ذخیره دسترسی‌ها');
    } finally {
      setSavingPermissions(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.email.trim() || !form.mobile.trim()) {
      setError('برای ساخت کاربر، واردکردن ایمیل و شماره موبایل هر دو الزامی است');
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
          email: form.email.trim(),
          mobile: form.mobile.trim(),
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

  const permissionCount = useMemo(() => selectedPermissions.length, [selectedPermissions]);

  return (
    <div>
      <PageHeader
        title="کاربران و دسترسی"
        subtitle="تعریف کاربران و تعیین دسترسی هر شخص به بخش‌های مختلف سامانه"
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
              <input className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} required minLength={3} />
            </div>
            <div>
              <label className="label">موبایل *</label>
              <input className="input" dir="ltr" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} required />
            </div>
            <div>
              <label className="label">ایمیل *</label>
              <input className="input" dir="ltr" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div>
              <label className="label">رمز عبور *</label>
              <input className="input" dir="ltr" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
            </div>
          </div>
          <p className="text-xs text-gray-400">
            پس از ایجاد کاربر، از گزینه «تنظیم دسترسی» برای تعیین بخش‌های مجاز استفاده کنید. سقف کاربران به پلن اشتراک بستگی دارد.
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
              <tr><th>نام</th><th>موبایل</th><th>ایمیل</th><th>نقش</th><th>وضعیت</th><th>آخرین ورود</th><th>دسترسی‌ها</th></tr>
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
                  <td className="text-xs text-gray-500">{u.roles?.join('، ') || 'بدون نقش'}</td>
                  <td><span className={`badge ${statusFa[u.status]?.color ?? 'bg-gray-100 text-gray-600'}`}>{statusFa[u.status]?.label ?? u.status}</span></td>
                  <td className="text-xs text-gray-400">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('fa-IR') : 'هرگز'}</td>
                  <td>
                    {u.isOwner ? <span className="text-xs text-gray-400">دسترسی کامل مالک</span> : (
                      <button onClick={() => openPermissions(u)} className="btn-secondary whitespace-nowrap px-3 py-1.5 text-xs">تنظیم دسترسی</button>
                    )}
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

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal="true" aria-label="تنظیم دسترسی کاربر">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="border-b px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-gray-900">دسترسی‌های کاربر</h2>
                  <p className="mt-1 text-sm text-gray-500">{editingUser.displayName} · {permissionCount} مجوز فعال</p>
                </div>
                <button onClick={() => setEditingUser(null)} className="btn-ghost" aria-label="بستن">✕</button>
              </div>
            </div>
            <div className="overflow-y-auto p-5">
              {loadingPermissions ? (
                <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
              ) : (
                <>
                  <Alert kind="info">مجوزهای انتخاب‌شده برای این کاربر فعال می‌شوند. در حساب گلخانه، این انتخاب‌ها به‌صورت دسترسی مستقیم کاربر ذخیره می‌شوند و می‌توانند مجوزهای نقش او را محدود یا تکمیل کنند.</Alert>
                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {permissionGroups.map((group) => (
                      <section key={group.title} className="rounded-xl border border-gray-200 p-4">
                        <h3 className="mb-3 font-semibold text-gray-800">{group.title}</h3>
                        <div className="space-y-2">
                          {group.items.map(([key, label]) => (
                            <label key={key} className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                              <input
                                type="checkbox"
                                className="mt-1 accent-emerald-600"
                                checked={selectedPermissions.includes(key)}
                                onChange={() => togglePermission(key)}
                              />
                              <span>{label}</span>
                            </label>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                  <p className="mt-4 text-xs leading-6 text-gray-400">
                    بعضی بخش‌ها هنوز در منوی سامانه فعال نشده‌اند. مجوزهای آن‌ها از همین حالا قابل نگهداری است، اما تا زمان پیاده‌سازی صفحه و کنترل سمت سرور، به معنی فعال‌شدن قابلیت آن بخش نیست.
                  </p>
                </>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-4">
              <button onClick={() => setEditingUser(null)} className="btn-secondary">انصراف</button>
              <button onClick={savePermissions} disabled={loadingPermissions || savingPermissions} className="btn-primary">
                {savingPermissions && <Spinner className="text-white" />} ذخیره دسترسی‌ها
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
