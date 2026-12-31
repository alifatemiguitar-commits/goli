'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

type Category = {
  id: string;
  name: string;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
};

const RECOMMENDED_CATEGORIES = [
  'گل شاخه‌بریده',
  'گل و گیاه آپارتمانی',
  'گلدان',
  'پایه و باکس',
  'لوازم تزئینی',
  'ملزومات گل‌آرایی',
  'سبد و ظروف',
  'خدمات',
];

export default function FloristCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Category[]>('/little-store/categories');
      setCategories(data);
      setError('');
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'دریافت دسته‌بندی‌ها ناموفق بود');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setDescription('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('نام دسته‌بندی را وارد کنید.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      if (editing) {
        await api(`/little-store/categories/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: cleanName, description, is_active: editing.is_active }),
        });
        setSuccess('دسته‌بندی ویرایش شد.');
      } else {
        await api('/little-store/categories', {
          method: 'POST',
          body: JSON.stringify({ name: cleanName, description, sort_order: categories.length, is_active: true }),
        });
        setSuccess('دسته‌بندی جدید اضافه شد.');
      }
      resetForm();
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'ذخیره دسته‌بندی ناموفق بود');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (category: Category) => {
    setError('');
    setSuccess('');
    try {
      await api(`/little-store/categories/${category.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !category.is_active }),
      });
      setSuccess(category.is_active ? 'دسته‌بندی غیرفعال شد.' : 'دسته‌بندی فعال شد.');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'تغییر وضعیت دسته‌بندی ناموفق بود');
    }
  };

  const addRecommended = async () => {
    const existing = new Map<string, Category>(categories.map((category) => [category.name.trim(), category] as const));
    const pending = RECOMMENDED_CATEGORIES.filter((categoryName) => {
      const category = existing.get(categoryName);
      return !category || !category.is_active;
    });
    if (pending.length === 0) {
      setSuccess('هر ۸ دسته‌بندی پیشنهادی فعال هستند.');
      return;
    }

    setSeeding(true);
    setError('');
    setSuccess('');
    let added = 0;
    let reactivated = 0;
    try {
      for (const categoryName of pending) {
        const category = existing.get(categoryName);
        if (category) {
          await api(`/little-store/categories/${category.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_active: true }),
          });
          reactivated += 1;
        } else {
          await api('/little-store/categories', {
            method: 'POST',
            body: JSON.stringify({
              name: categoryName,
              sort_order: RECOMMENDED_CATEGORIES.indexOf(categoryName),
              is_active: true,
            }),
          });
          added += 1;
        }
      }
      setSuccess(`${added} دسته جدید اضافه و ${reactivated} دسته غیرفعال دوباره فعال شد.`);
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'تکمیل دسته‌بندی‌های پیشنهادی کامل نشد. دوباره تلاش کنید.');
      await load();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="دسته‌بندی کالاهای گلفروشی"
        subtitle="دسته‌بندی‌ها برای تفکیک محصولات در ورود کالا و مدیریت انبار استفاده می‌شوند."
        actions={<button type="button" onClick={addRecommended} disabled={seeding || loading} className="btn-primary">{seeding && <Spinner className="text-white" />} افزودن ۸ دسته پیشنهادی</button>}
      />

      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert kind="success">{success}</Alert></div>}

      <form onSubmit={save} className="card mb-6 space-y-4">
        <h2 className="font-bold">{editing ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">نام دسته‌بندی *</label>
            <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="مثلاً گل شاخه‌بریده" required maxLength={150} />
          </div>
          <div>
            <label className="label">توضیحات (اختیاری)</label>
            <input className="input" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="توضیح کوتاه درباره این دسته" />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className="btn-primary">{saving && <Spinner className="text-white" />} {editing ? 'ذخیره تغییرات' : 'افزودن دسته'}</button>
          {editing && <button type="button" onClick={resetForm} className="btn-secondary">انصراف</button>}
        </div>
      </form>

      <div className="card overflow-x-auto p-0">
        <div className="border-b border-gray-100 p-4 font-bold">فهرست دسته‌بندی‌ها</div>
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : categories.length === 0 ? (
          <EmptyState message="هنوز دسته‌بندی‌ای ثبت نشده است. می‌توانید ۸ دسته پیشنهادی را اضافه کنید." />
        ) : (
          <table className="table-base">
            <thead><tr><th>نام دسته</th><th>توضیحات</th><th>وضعیت</th><th></th></tr></thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id}>
                  <td className="font-medium">{category.name}</td>
                  <td>{category.description || '—'}</td>
                  <td><span className={`badge ${category.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>{category.is_active ? 'فعال' : 'غیرفعال'}</span></td>
                  <td className="whitespace-nowrap text-left">
                    <button type="button" onClick={() => { setEditing(category); setName(category.name); setDescription(category.description ?? ''); }} className="btn-ghost px-2 py-1 text-xs">ویرایش</button>
                    <button type="button" onClick={() => void toggleActive(category)} className="btn-ghost px-2 py-1 text-xs">{category.is_active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-3 text-xs text-gray-500">غیرفعال‌کردن یک دسته، آن را حذف نمی‌کند و ارتباط محصولات قبلی با آن حفظ می‌شود.</p>
    </div>
  );
}
