'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

type Category = { id: string; name: string; is_active: boolean };
type Unit = { id: string; name: string; symbol: string; is_active: boolean };
type Conversion = {
  id: string;
  from_unit_id: string;
  to_unit_id: string;
  conversion_factor: string | number;
  is_purchase_unit: boolean;
  is_sale_unit: boolean;
  is_consumption_unit: boolean;
  is_active: boolean;
  from_unit?: Unit;
  to_unit?: Unit;
};
type Product = {
  id: string;
  name: string;
  sku?: string | null;
  category_id: string;
  base_unit_id: string;
  category?: Category;
  base_unit?: Unit;
  is_active: boolean;
};

const emptyForm = { name: '', sku: '', category_id: '', base_unit_id: '' };

export default function FloristProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitName, setUnitName] = useState('');
  const [unitSymbol, setUnitSymbol] = useState('');
  const [unitType, setUnitType] = useState<'COUNT' | 'LENGTH' | 'WEIGHT' | 'VOLUME' | 'OTHER'>('COUNT');
  const [conversionProductId, setConversionProductId] = useState('');
  const [conversions, setConversions] = useState<Conversion[]>([]);
  const [conversionUnitId, setConversionUnitId] = useState('');
  const [conversionFactor, setConversionFactor] = useState('');
  const [conversionPurchase, setConversionPurchase] = useState(true);
  const [conversionSale, setConversionSale] = useState(false);
  const [conversionConsumption, setConversionConsumption] = useState(false);
  const [savingConversion, setSavingConversion] = useState(false);
  const [savingUnit, setSavingUnit] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productData, categoryData, unitData] = await Promise.all([
        api<Product[]>('/little-store/products'),
        api<Category[]>('/little-store/categories'),
        api<Unit[]>('/little-store/units'),
      ]);
      setProducts(productData);
      setCategories(categoryData.filter((category) => category.is_active && category.name !== 'خدمات'));
      setUnits(unitData.filter((unit) => unit.is_active));
      setError('');
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'دریافت اطلاعات کالاها ناموفق بود');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!conversionProductId) {
      setConversions([]);
      return;
    }
    let cancelled = false;
    api<Conversion[]>(`/little-store/products/${conversionProductId}/conversions`)
      .then((data) => { if (!cancelled) setConversions(data); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiRequestError ? e.message : 'دریافت تبدیل واحدها ناموفق بود'); });
    return () => { cancelled = true; };
  }, [conversionProductId]);

  const saveConversion = async (event: React.FormEvent) => {
    event.preventDefault();
    const product = products.find((item) => item.id === conversionProductId);
    if (!product || !conversionUnitId || !conversionFactor.trim() || !Number.isFinite(Number(conversionFactor)) || Number(conversionFactor) <= 0) {
      setError('کالا، واحد و ضریب تبدیل معتبر را انتخاب کنید.');
      return;
    }
    if (!conversionPurchase && !conversionSale && !conversionConsumption) {
      setError('حداقل یک کاربرد برای این تبدیل انتخاب کنید.');
      return;
    }
    setSavingConversion(true);
    setError('');
    setSuccess('');
    try {
      await api(`/little-store/products/${conversionProductId}/conversions`, {
        method: 'POST',
        body: JSON.stringify({
          from_unit_id: conversionUnitId,
          to_unit_id: product.base_unit_id,
          conversion_factor: Number(conversionFactor),
          is_purchase_unit: conversionPurchase,
          is_sale_unit: conversionSale,
          is_consumption_unit: conversionConsumption,
          is_active: true,
        }),
      });
      setConversionUnitId('');
      setConversionFactor('');
      setSuccess('تبدیل واحد کالا ثبت شد.');
      const data = await api<Conversion[]>(`/little-store/products/${conversionProductId}/conversions`);
      setConversions(data);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'ثبت تبدیل واحد ناموفق بود');
    } finally {
      setSavingConversion(false);
    }
  };

  const toggleConversion = async (conversion: Conversion) => {
    setError('');
    setSuccess('');
    try {
      await api(`/little-store/products/${conversionProductId}/conversions/${conversion.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !conversion.is_active }),
      });
      const data = await api<Conversion[]>(`/little-store/products/${conversionProductId}/conversions`);
      setConversions(data);
      setSuccess(conversion.is_active ? 'تبدیل واحد غیرفعال شد.' : 'تبدیل واحد فعال شد.');
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'تغییر وضعیت تبدیل واحد ناموفق بود');
    }
  };

  const saveUnit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!unitName.trim() || !unitSymbol.trim()) {
      setError('نام و نماد واحد را وارد کنید.');
      return;
    }
    setSavingUnit(true);
    setError('');
    setSuccess('');
    try {
      await api('/little-store/units', {
        method: 'POST',
        body: JSON.stringify({ name: unitName.trim(), symbol: unitSymbol.trim(), unit_type: unitType, is_active: true }),
      });
      setUnitName('');
      setUnitSymbol('');
      setSuccess('واحد جدید اضافه شد.');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'ثبت واحد ناموفق بود');
    } finally {
      setSavingUnit(false);
    }
  };

  const reset = () => {
    setEditing(null);
    setForm(emptyForm);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!form.name.trim() || !form.category_id || !form.base_unit_id) {
      setError('نام کالا، دسته‌بندی و واحد پایه را انتخاب کنید.');
      return;
    }

    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        sku: form.sku.trim() || undefined,
        category_id: form.category_id,
        base_unit_id: form.base_unit_id,
      };
      if (editing) {
        await api(`/little-store/products/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        setSuccess('اطلاعات کالا به‌روزرسانی شد.');
      } else {
        await api('/little-store/products', { method: 'POST', body: JSON.stringify(body) });
        setSuccess('کالای جدید اضافه شد.');
      }
      reset();
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'ذخیره کالا ناموفق بود');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (product: Product) => {
    setError('');
    setSuccess('');
    try {
      await api(`/little-store/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !product.is_active }),
      });
      setSuccess(product.is_active ? 'کالا غیرفعال شد.' : 'کالا فعال شد.');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'تغییر وضعیت کالا ناموفق بود');
    }
  };

  const startEdit = (product: Product) => {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku ?? '',
      category_id: product.category_id,
      base_unit_id: product.base_unit_id,
    });
  };

  return (
    <div>
      <PageHeader title="محصولات انبار گلفروشی" subtitle="هر کالای فیزیکی باید به یکی از دسته‌بندی‌ها و یک واحد پایه متصل باشد." />
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert kind="success">{success}</Alert></div>}

      <form onSubmit={saveUnit} className="card mb-6 space-y-4">
        <h2 className="font-bold">تعریف واحد اندازه‌گیری</h2>
        <p className="text-sm text-gray-500">واحدهایی مثل شاخه، عدد، بسته، متر یا کیلوگرم را یک‌بار تعریف کنید تا هنگام ثبت کالا قابل انتخاب باشند.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label className="label">نام واحد *</label>
            <input className="input" value={unitName} onChange={(event) => setUnitName(event.target.value)} placeholder="مثلاً شاخه" required maxLength={100} />
          </div>
          <div>
            <label className="label">نماد واحد *</label>
            <input className="input" value={unitSymbol} onChange={(event) => setUnitSymbol(event.target.value)} placeholder="مثلاً شاخه" required maxLength={30} />
          </div>
          <div>
            <label className="label">نوع واحد</label>
            <select className="input" value={unitType} onChange={(event) => setUnitType(event.target.value as typeof unitType)}>
              <option value="COUNT">تعدادی</option>
              <option value="LENGTH">طول</option>
              <option value="WEIGHT">وزن</option>
              <option value="VOLUME">حجم</option>
              <option value="OTHER">سایر</option>
            </select>
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={savingUnit} className="btn-primary w-full">{savingUnit && <Spinner className="text-white" />} افزودن واحد</button>
          </div>
        </div>
      </form>

      <section className="card mb-6 space-y-4">
        <h2 className="font-bold">تبدیل واحد هر کالا</h2>
        <p className="text-sm text-gray-500">ضریب را به معنی تعداد واحد پایه در هر یک واحد انتخابی وارد کنید؛ مثلاً هر بسته ۱۰ شاخه = ضریب ۱۰. واحد انتخابی به واحد پایه همان کالا تبدیل می‌شود.</p>
        <div>
          <label className="label">انتخاب کالا</label>
          <select className="input" value={conversionProductId} onChange={(event) => { setConversionProductId(event.target.value); setConversionUnitId(''); }}>
            <option value="">انتخاب کالا برای تعریف تبدیل…</option>
            {products.filter((product) => product.is_active).map((product) => <option key={product.id} value={product.id}>{product.name} — واحد پایه: {product.base_unit?.name ?? 'نامشخص'}</option>)}
          </select>
        </div>
        {conversionProductId && <>
          <form onSubmit={saveConversion} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">واحد خرید/فروش/مصرف</label>
              <select className="input" value={conversionUnitId} onChange={(event) => setConversionUnitId(event.target.value)} required>
                <option value="">انتخاب واحد…</option>
                {units.filter((unit) => unit.id !== products.find((product) => product.id === conversionProductId)?.base_unit_id).map((unit) => <option key={unit.id} value={unit.id}>{unit.name} ({unit.symbol})</option>)}
              </select>
            </div>
            <div>
              <label className="label">ضریب تبدیل به واحد پایه</label>
              <input className="input" type="number" min="0.000001" step="0.000001" value={conversionFactor} onChange={(event) => setConversionFactor(event.target.value)} placeholder="مثلاً ۱۰" required />
            </div>
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="flex items-center gap-1"><input type="checkbox" checked={conversionPurchase} onChange={(event) => setConversionPurchase(event.target.checked)} /> خرید</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={conversionSale} onChange={(event) => setConversionSale(event.target.checked)} /> فروش</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={conversionConsumption} onChange={(event) => setConversionConsumption(event.target.checked)} /> مصرف</label>
            </div>
            <div className="flex items-end"><button type="submit" disabled={savingConversion || !conversionUnitId} className="btn-primary w-full">{savingConversion && <Spinner className="text-white" />} ثبت تبدیل</button></div>
          </form>
          {conversions.length > 0 ? <div className="overflow-x-auto"><table className="table-base"><thead><tr><th>از واحد</th><th>ضریب</th><th>به واحد پایه</th><th>کاربرد</th><th>وضعیت</th><th></th></tr></thead><tbody>{conversions.map((conversion) => <tr key={conversion.id}><td>{conversion.from_unit?.name ?? '—'}</td><td>{conversion.conversion_factor}</td><td>{conversion.to_unit?.name ?? '—'}</td><td>{[conversion.is_purchase_unit && 'خرید', conversion.is_sale_unit && 'فروش', conversion.is_consumption_unit && 'مصرف'].filter(Boolean).join('، ') || '—'}</td><td>{conversion.is_active ? 'فعال' : 'غیرفعال'}</td><td><button type="button" onClick={() => void toggleConversion(conversion)} className="btn-ghost px-2 py-1 text-xs">{conversion.is_active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button></td></tr>)}</tbody></table></div> : <p className="text-sm text-gray-500">برای این کالا هنوز تبدیل واحدی ثبت نشده است.</p>}
        </>}
      </section>

      <form onSubmit={save} className="card mb-6 space-y-4">
        <h2 className="font-bold">{editing ? 'ویرایش کالا' : 'افزودن کالای جدید'}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">نام کالا *</label>
            <input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="مثلاً رز هلندی قرمز" required maxLength={200} />
          </div>
          <div>
            <label className="label">کد کالا (اختیاری)</label>
            <input className="input" dir="ltr" value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} maxLength={80} />
          </div>
          <div>
            <label className="label">دسته‌بندی *</label>
            <select className="input" value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })} required>
              <option value="">انتخاب دسته‌بندی…</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">واحد پایه *</label>
            <select className="input" value={form.base_unit_id} onChange={(event) => setForm({ ...form, base_unit_id: event.target.value })} required>
              <option value="">انتخاب واحد…</option>
              {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name} ({unit.symbol})</option>)}
            </select>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={saving || categories.length === 0 || units.length === 0} className="btn-primary">{saving && <Spinner className="text-white" />} {editing ? 'ذخیره تغییرات' : 'افزودن کالا'}</button>
          {editing && <button type="button" onClick={reset} className="btn-secondary">انصراف</button>}
        </div>
        {(categories.length === 0 || units.length === 0) && (
          <Alert kind="info">برای ثبت کالا ابتدا دسته‌بندی و واحد پایه فعال تعریف کنید.</Alert>
        )}
      </form>

      <div className="card overflow-x-auto p-0">
        <div className="border-b border-gray-100 p-4 font-bold">فهرست کالاهای انبار</div>
        {loading ? (
          <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>
        ) : products.length === 0 ? (
          <EmptyState message="هنوز کالایی در انبار گلفروشی تعریف نشده است." />
        ) : (
          <table className="table-base">
            <thead><tr><th>نام کالا</th><th>دسته‌بندی</th><th>واحد پایه</th><th>کد</th><th>وضعیت</th><th></th></tr></thead>
            <tbody>{products.map((product) => (
              <tr key={product.id}>
                <td className="font-medium">{product.name}</td>
                <td>{product.category?.name ?? '—'}</td>
                <td>{product.base_unit?.name ?? '—'}</td>
                <td dir="ltr">{product.sku ?? '—'}</td>
                <td><span className={`badge ${product.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>{product.is_active ? 'فعال' : 'غیرفعال'}</span></td>
                <td className="whitespace-nowrap text-left">
                  <button type="button" onClick={() => startEdit(product)} className="btn-ghost px-2 py-1 text-xs">ویرایش</button>
                  <button type="button" onClick={() => void toggleActive(product)} className="btn-ghost px-2 py-1 text-xs">{product.is_active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <p className="mt-3 text-xs text-gray-500">این فهرست مخصوص انبار گلفروشی است و از بخش قدیمی محصولات گلخانه‌ای جداست.</p>
    </div>
  );
}
