'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiRequestError, faNumber, toman } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

type OrderStatus = 'REGISTERED' | 'IN_PROGRESS' | 'READY' | 'DELIVERED' | 'CANCELED';
type OrderPayment = {
  id: string;
  amount: string | number;
  payment_method: 'CASH' | 'CARD';
  reference_no?: string | null;
  created_at: string;
};

type OrderProduct = {
  id: string;
  name: string;
  is_active: boolean;
  base_unit_id: string;
  base_unit?: { id: string; name: string; symbol: string };
};

type ProductConsumptionConversion = {
  id: string;
  from_unit_id: string;
  to_unit_id: string;
  is_consumption_unit: boolean;
  is_active: boolean;
  from_unit: { id: string; name: string; symbol: string };
};

type OrderItem = {
  id: string;
  product_id: string;
  unit_id: string;
  quantity: string | number;
  base_quantity: string | number;
  description?: string | null;
  product: { name: string };
  unit: { name: string; symbol: string };
};

type OrderCostSummary = {
  order: {
    id: string;
    order_no: string;
    title: string;
    customer_name: string;
    scheduled_at: string;
    status: OrderStatus;
    total_amount: number;
    received_amount: number;
    remaining_amount: number;
  };
  lines: Array<{
    item_id: string;
    product_name: string;
    quantity: number;
    unit: string;
    base_quantity: number;
    description?: string | null;
    consumed: boolean;
    total_cost: number;
    allocations: Array<{
      batch_id: string;
      batch_received_at: string;
      quantity_base: number;
      unit_cost: number;
      total_cost: number;
    }>;
  }>;
  totals: {
    material_cost: number;
    revenue: number | null;
    gross_profit_before_overheads: number | null;
    accounting_material_cost: number | null;
    is_delivered: boolean;
  };
  note: string;
};

type OrderProfitSummary = {
  filters: { from: string; to: string; group_by: 'day' | 'month' };
  totals: {
    revenue: number;
    material_cost: number;
    gross_profit_before_overheads: number;
    delivered_orders: number;
  };
  series: Array<{
    period: string;
    revenue: number;
    material_cost: number;
    gross_profit_before_overheads: number;
    delivered_orders: number;
  }>;
  note: string;
};

type OrderConsumptionSummary = {
  filters: { from: string; to: string };
  totals: {
    products_count: number;
    quantity_base: number;
    material_cost: number;
    orders_count: number;
  };
  lines: Array<{
    product_id: string;
    product_name: string;
    unit: string;
    quantity_base: number;
    material_cost: number;
    orders_count: number;
    issue_count: number;
  }>;
  note: string;
};

type InventoryMovementSummary = {
  filters: { from: string; to: string };
  totals: {
    products_count: number;
    opening_quantity: number;
    incoming_quantity: number;
    outgoing_quantity: number;
    closing_quantity: number;
    incoming_cost: number;
    outgoing_cost: number;
  };
  lines: Array<{
    product_id: string;
    product_name: string;
    sku?: string | null;
    unit: string;
    min_stock: number;
    opening_quantity: number;
    incoming_quantity: number;
    outgoing_quantity: number;
    closing_quantity: number;
    incoming_cost: number;
    outgoing_cost: number;
    below_minimum: boolean;
  }>;
  note: string;
};

type Order = {
  id: string;
  order_no: string;
  customer_name: string;
  customer_phone?: string | null;
  service_type: string;
  title: string;
  description?: string | null;
  scheduled_at: string;
  delivery_address?: string | null;
  vehicle_details?: string | null;
  total_amount: string | number;
  deposit_amount: string | number;
  received_amount: string | number;
  payments?: OrderPayment[];
  items?: OrderItem[];
  status: OrderStatus;
};

const serviceTypes = [
  { value: 'WEDDING_CAR', label: 'ماشین عروس' },
  { value: 'BRIDAL_BOUQUET', label: 'دسته‌گل عروس' },
  { value: 'CEREMONY', label: 'گل‌آرایی مراسم' },
  { value: 'FLOWER_ARRANGEMENT', label: 'سبد و باکس گل' },
  { value: 'CUSTOM', label: 'سفارش خاص' },
];

const statusLabels: Record<OrderStatus, string> = {
  REGISTERED: 'ثبت‌شده',
  IN_PROGRESS: 'در حال آماده‌سازی',
  READY: 'آماده تحویل',
  DELIVERED: 'تحویل‌شده',
  CANCELED: 'لغوشده',
};

const statusStyles: Record<OrderStatus, string> = {
  REGISTERED: 'bg-blue-50 text-blue-700',
  IN_PROGRESS: 'bg-amber-50 text-amber-700',
  READY: 'bg-emerald-50 text-emerald-700',
  DELIVERED: 'bg-gray-100 text-gray-700',
  CANCELED: 'bg-red-50 text-red-700',
};

function localDateTimeValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function orderDate(value: string) {
  return new Date(value).toLocaleString('fa-IR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function FloristOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<OrderProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filter, setFilter] = useState<'UPCOMING' | 'TODAY' | 'TOMORROW' | 'ALL'>('UPCOMING');
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    service_type: 'WEDDING_CAR',
    title: '',
    description: '',
    scheduled_at: localDateTimeValue(new Date(Date.now() + 86400000)),
    delivery_address: '',
    vehicle_details: '',
    total_amount: '',
  });
  const [itemTargetId, setItemTargetId] = useState('');
  const [itemSaving, setItemSaving] = useState(false);
  const [itemUnits, setItemUnits] = useState<Array<{ id: string; name: string; symbol: string }>>([]);
  const [itemUnitsLoading, setItemUnitsLoading] = useState(false);
  const [itemForm, setItemForm] = useState({ product_id: '', unit_id: '', quantity: '1', description: '' });
  const [paymentTargetId, setPaymentTargetId] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentKey, setPaymentKey] = useState('');
  const [profitFrom, setProfitFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return date.toISOString().slice(0, 10);
  });
  const [profitTo, setProfitTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [profitGroupBy, setProfitGroupBy] = useState<'day' | 'month'>('day');
  const [profitReport, setProfitReport] = useState<OrderProfitSummary | null>(null);
  const [profitLoading, setProfitLoading] = useState(false);
  const [consumptionReport, setConsumptionReport] = useState<OrderConsumptionSummary | null>(null);
  const [consumptionLoading, setConsumptionLoading] = useState(false);
  const [movementReport, setMovementReport] = useState<InventoryMovementSummary | null>(null);
  const [movementLoading, setMovementLoading] = useState(false);
  const [costSummaryOrderId, setCostSummaryOrderId] = useState('');
  const [costSummaryByOrder, setCostSummaryByOrder] = useState<Record<string, OrderCostSummary>>({});
  const [costSummaryLoadingId, setCostSummaryLoadingId] = useState('');
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    payment_method: 'CASH' as 'CASH' | 'CARD',
    reference_no: '',
    description: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setCostSummaryByOrder({});
    try {
      const [data, productData] = await Promise.all([
        api<Order[]>('/little-store/orders'),
        api<OrderProduct[]>('/little-store/products'),
      ]);
      setOrders(data);
      setProducts(productData.filter((product) => product.is_active && product.base_unit_id));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در دریافت سفارش‌ها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visibleOrders = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return orders.filter((order) => {
      if (filter === 'ALL') return true;
      const date = new Date(order.scheduled_at);
      if (filter === 'TODAY') return date >= start && date < end;
      if (filter === 'TOMORROW') {
        const tomorrowStart = new Date(end);
        const tomorrowEnd = new Date(tomorrowStart);
        tomorrowEnd.setDate(tomorrowEnd.getDate() + 1);
        return date >= tomorrowStart && date < tomorrowEnd;
      }
      return date >= start && order.status !== 'DELIVERED' && order.status !== 'CANCELED';
    });
  }, [orders, filter]);

  const orderStats = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    const dayAfterTomorrow = new Date(tomorrowStart);
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);
    const active = orders.filter((order) => order.status !== 'DELIVERED' && order.status !== 'CANCELED');
    return {
      today: active.filter((order) => {
        const date = new Date(order.scheduled_at);
        return date >= todayStart && date < tomorrowStart;
      }).length,
      tomorrow: active.filter((order) => {
        const date = new Date(order.scheduled_at);
        return date >= tomorrowStart && date < dayAfterTomorrow;
      }).length,
      inProgress: active.filter((order) => order.status === 'IN_PROGRESS').length,
      remaining: active.reduce((sum, order) => sum + Math.max(0, Number(order.total_amount) - Number(order.received_amount || 0)), 0),
    };
  }, [orders]);

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function createOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const total = Number(form.total_amount);
      if (!Number.isFinite(total) || total < 0) {
        setError('مبلغ کل سفارش را درست وارد کنید.');
        return;
      }
      const orderNo = `ORD-${Date.now()}`;
      await api('/little-store/orders', {
        method: 'POST',
        body: JSON.stringify({
          order_no: orderNo,
          customer_name: form.customer_name.trim(),
          customer_phone: form.customer_phone.trim() || undefined,
          service_type: form.service_type,
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          scheduled_at: new Date(form.scheduled_at).toISOString(),
          delivery_address: form.delivery_address.trim() || undefined,
          vehicle_details: form.service_type === 'WEDDING_CAR' ? form.vehicle_details.trim() || undefined : undefined,
          total_amount: total,
        }),
      });
      setSuccess('سفارش با موفقیت ثبت شد.');
      setForm((current) => ({
        ...current,
        customer_name: '', customer_phone: '', title: '', description: '',
        delivery_address: '', vehicle_details: '', total_amount: '',
      }));
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'ثبت سفارش انجام نشد.');
    } finally {
      setSaving(false);
    }
  }

  async function loadItemUnits(productId: string) {
    const product = products.find((entry) => entry.id === productId);
    if (!product) {
      setItemUnits([]);
      return;
    }
    setItemUnitsLoading(true);
    try {
      const conversions = await api<ProductConsumptionConversion[]>(
        '/little-store/products/' + productId + '/conversions',
      );
      const eligible = conversions
        .filter((conversion) =>
          conversion.is_active &&
          conversion.is_consumption_unit &&
          conversion.to_unit_id === product.base_unit_id,
        )
        .map((conversion) => conversion.from_unit);
      const base = product.base_unit;
      const units = [
        ...(base ? [base] : [{ id: product.base_unit_id, name: 'واحد پایه', symbol: '' }]),
        ...eligible.filter((unit) => unit.id !== product.base_unit_id),
      ];
      setItemUnits(units);
      setItemForm((current) => ({
        ...current,
        unit_id: units.some((unit) => unit.id === current.unit_id)
          ? current.unit_id
          : units[0]?.id || '',
      }));
    } catch (e) {
      setItemUnits([]);
      setError(e instanceof ApiRequestError ? e.message : 'دریافت واحدهای مصرف کالا انجام نشد.');
    } finally {
      setItemUnitsLoading(false);
    }
  }

  async function openItemForm(order: Order) {
    const productId = products[0]?.id || '';
    setItemTargetId(order.id);
    setItemForm({ product_id: productId, unit_id: '', quantity: '1', description: '' });
    if (productId) await loadItemUnits(productId);
    else setItemUnits([]);
  }

  async function selectItemProduct(productId: string) {
    setItemForm((current) => ({ ...current, product_id: productId, unit_id: '' }));
    await loadItemUnits(productId);
  }

  async function addOrderItem(event: React.FormEvent<HTMLFormElement>, order: Order) {
    event.preventDefault();
    const product = products.find((entry) => entry.id === itemForm.product_id);
    const quantity = Number(itemForm.quantity);
    if (!product || !itemForm.unit_id || !Number.isFinite(quantity) || quantity <= 0 || Number(quantity.toFixed(3)) !== quantity) {
      setError('کالا و مقدار معتبر را انتخاب کنید.');
      return;
    }
    setItemSaving(true);
    setError('');
    setSuccess('');
    try {
      await api('/little-store/orders/' + order.id + '/items', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          unit_id: itemForm.unit_id,
          quantity,
          description: itemForm.description.trim() || undefined,
        }),
      });
      setSuccess('قلم مصرفی به سفارش ' + order.order_no + ' اضافه شد؛ موجودی انبار هنوز کسر نشده است.');
      setItemTargetId('');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'افزودن قلم به سفارش انجام نشد.');
    } finally {
      setItemSaving(false);
    }
  }

  async function removeOrderItem(order: Order, item: OrderItem) {
    if (!window.confirm('قلم «' + item.product.name + '» از سفارش حذف شود؟')) return;
    setError('');
    setSuccess('');
    try {
      await api('/little-store/orders/' + order.id + '/items/' + item.id, { method: 'DELETE' });
      setSuccess('قلم از سفارش ' + order.order_no + ' حذف شد.');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'حذف قلم سفارش انجام نشد.');
    }
  }

  async function loadProfitSummary() {
    setProfitLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        from: profitFrom,
        to: profitTo,
        groupBy: profitGroupBy,
      });
      const report = await api<OrderProfitSummary>(
        '/little-store/orders/profit-summary?' + query.toString(),
      );
      setProfitReport(report);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'دریافت گزارش سود سفارش‌ها انجام نشد.');
    } finally {
      setProfitLoading(false);
    }
  }

  async function loadConsumptionSummary() {
    setConsumptionLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ from: profitFrom, to: profitTo });
      const report = await api<OrderConsumptionSummary>(
        '/little-store/orders/consumption-summary?' + query.toString(),
      );
      setConsumptionReport(report);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'دریافت گزارش مواد مصرفی انجام نشد.');
    } finally {
      setConsumptionLoading(false);
    }
  }

  async function loadInventoryMovementSummary() {
    setMovementLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ from: profitFrom, to: profitTo });
      const report = await api<InventoryMovementSummary>(
        '/little-store/inventory/movement-summary?' + query.toString(),
      );
      setMovementReport(report);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'دریافت گزارش گردش انبار انجام نشد.');
    } finally {
      setMovementLoading(false);
    }
  }

  async function toggleCostSummary(order: Order) {
    if (costSummaryOrderId === order.id) {
      setCostSummaryOrderId('');
      return;
    }
    setCostSummaryOrderId(order.id);
    if (costSummaryByOrder[order.id]) return;
    setCostSummaryLoadingId(order.id);
    setError('');
    try {
      const summary = await api<OrderCostSummary>(
        '/little-store/orders/' + order.id + '/cost-summary',
      );
      setCostSummaryByOrder((current) => ({ ...current, [order.id]: summary }));
    } catch (e) {
      setCostSummaryOrderId('');
      setError(e instanceof ApiRequestError ? e.message : 'دریافت گزارش بهای سفارش انجام نشد.');
    } finally {
      setCostSummaryLoadingId('');
    }
  }

  function openPaymentForm(order: Order) {
    const remaining = Math.max(0, Number(order.total_amount) - Number(order.received_amount || 0));
    setPaymentTargetId(order.id);
    setPaymentKey(crypto.randomUUID());
    setPaymentForm({ amount: String(remaining), payment_method: 'CASH', reference_no: '', description: '' });
  }

  async function recordPayment(event: React.FormEvent<HTMLFormElement>, order: Order) {
    event.preventDefault();
    const amount = Number(paymentForm.amount);
    const remaining = Math.max(0, Number(order.total_amount) - Number(order.received_amount || 0));
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > remaining) {
      setError('مبلغ دریافتی باید مثبت و حداکثر برابر مانده سفارش باشد.');
      return;
    }
    if (!paymentKey) { setError('شناسه ثبت پرداخت آماده نیست؛ فرم را ببندید و دوباره باز کنید.'); return; }
    setPaymentSaving(true);
    setError('');
    setSuccess('');
    try {
      await api('/little-store/orders/' + order.id + '/payments', {
        method: 'POST',
        body: JSON.stringify({
          amount,
          payment_method: paymentForm.payment_method,
          reference_no: paymentForm.reference_no.trim() || undefined,
          description: paymentForm.description.trim() || undefined,
          idempotency_key: paymentKey,
        }),
      });
      setSuccess('دریافت وجه برای سفارش ' + order.order_no + ' ثبت و در حسابداری منظور شد.');
      setPaymentTargetId('');
      setPaymentKey('');
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'ثبت دریافت وجه انجام نشد.');
    } finally { setPaymentSaving(false); }
  }

  async function changeStatus(order: Order, status: OrderStatus) {
    if (status === 'DELIVERED' && !window.confirm('با ثبت تحویل، مواد مصرفی سفارش به روش FIFO از انبار کسر و درآمد و بهای مصرف ثبت می‌شود. ادامه می‌دهید؟')) return;
    setError('');
    setSuccess('');
    try {
      await api(`/little-store/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSuccess(`وضعیت سفارش ${order.order_no} به «${statusLabels[status]}» تغییر کرد.`);
      await load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'تغییر وضعیت سفارش انجام نشد.');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="سفارش‌ها و خدمات گل‌آرایی" subtitle="ثبت سفارش‌های آینده و پیگیری آماده‌سازی و تحویل" />
      {error && <Alert kind="error">{error}</Alert>}
      {success && <Alert kind="success">{success}</Alert>}

      <section className="card space-y-4">
        <h2 className="text-lg font-bold text-gray-900">ثبت سفارش جدید</h2>
        <form onSubmit={createOrder} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="field-label">نام مشتری<input className="input-base mt-1" required maxLength={150} value={form.customer_name} onChange={(e) => update('customer_name', e.target.value)} /></label>
          <label className="field-label">شماره تماس<input className="input-base mt-1" type="tel" value={form.customer_phone} onChange={(e) => update('customer_phone', e.target.value)} /></label>
          <label className="field-label">نوع سفارش<select className="input-base mt-1" value={form.service_type} onChange={(e) => update('service_type', e.target.value)}>{serviceTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className="field-label">عنوان یا شرح کوتاه سفارش<input className="input-base mt-1" required maxLength={200} placeholder="مثلاً گل‌آرایی پژو ۲۰۷ سفید" value={form.title} onChange={(e) => update('title', e.target.value)} /></label>
          <label className="field-label">تاریخ و ساعت موردنیاز<input className="input-base mt-1" type="datetime-local" required value={form.scheduled_at} onChange={(e) => update('scheduled_at', e.target.value)} /></label>
          <label className="field-label">آدرس اجرا یا تحویل<input className="input-base mt-1" value={form.delivery_address} onChange={(e) => update('delivery_address', e.target.value)} /></label>
          {form.service_type === 'WEDDING_CAR' && <label className="field-label md:col-span-2">مشخصات خودرو<input className="input-base mt-1" placeholder="مدل، رنگ و توضیحات خودرو" value={form.vehicle_details} onChange={(e) => update('vehicle_details', e.target.value)} /></label>}
          <label className="field-label">مبلغ کل (تومان)<input className="input-base mt-1" type="number" min="0" step="1" required value={form.total_amount} onChange={(e) => update('total_amount', e.target.value)} /></label>
          <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800 md:col-span-2">پس از ثبت سفارش، هر مبلغ دریافتی را از بخش «ثبت دریافت وجه» همان سفارش ثبت کنید تا رسید و سند حسابداری آن هم‌زمان ایجاد شود.</div>
          <label className="field-label md:col-span-2">توضیحات تکمیلی<textarea className="input-base mt-1 min-h-20" value={form.description} onChange={(e) => update('description', e.target.value)} /></label>
          <div className="md:col-span-2"><button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">{saving ? 'در حال ثبت…' : 'ثبت سفارش'}</button></div>
        </form>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><div className="text-sm text-gray-500">موعد امروز</div><div className="mt-1 text-2xl font-bold text-gray-900">{faNumber(orderStats.today)}</div></div>
        <div className="card"><div className="text-sm text-gray-500">موعد فردا</div><div className="mt-1 text-2xl font-bold text-gray-900">{faNumber(orderStats.tomorrow)}</div></div>
        <div className="card"><div className="text-sm text-gray-500">در حال آماده‌سازی</div><div className="mt-1 text-2xl font-bold text-gray-900">{faNumber(orderStats.inProgress)}</div></div>
        <div className="card"><div className="text-sm text-gray-500">مانده سفارش‌های فعال</div><div className="mt-1 text-lg font-bold text-gray-900">{toman(orderStats.remaining)}</div></div>
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">گزارش سود سفارش‌ها</h2>
          <p className="mt-1 text-xs text-gray-500">درآمد و بهای مواد بر اساس زمان ثبت سند تحویل سفارش محاسبه می‌شود.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="field-label">از تاریخ<input type="date" className="input-base mt-1" value={profitFrom} max={profitTo} onChange={(e) => setProfitFrom(e.target.value)} /></label>
          <label className="field-label">تا تاریخ<input type="date" className="input-base mt-1" value={profitTo} min={profitFrom} onChange={(e) => setProfitTo(e.target.value)} /></label>
          <label className="field-label">نوع گزارش<select className="input-base mt-1" value={profitGroupBy} onChange={(e) => setProfitGroupBy(e.target.value as 'day' | 'month')}><option value="day">روزانه</option><option value="month">ماهانه</option></select></label>
          <div className="flex items-end"><button type="button" className="btn-primary w-full disabled:opacity-50" disabled={profitLoading || !profitFrom || !profitTo || profitFrom > profitTo} onClick={() => void loadProfitSummary()}>{profitLoading ? 'در حال تهیه گزارش…' : 'نمایش گزارش'}</button></div>
        </div>
        {profitReport && <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">درآمد سفارش‌های تحویل‌شده</div><div className="mt-1 font-bold">{toman(profitReport.totals.revenue)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">بهای مواد مصرفی FIFO</div><div className="mt-1 font-bold">{toman(profitReport.totals.material_cost)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">سود ناخالص پیش از هزینه‌های جانبی</div><div className="mt-1 font-bold">{toman(profitReport.totals.gross_profit_before_overheads)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">تعداد سفارش تحویل‌شده</div><div className="mt-1 font-bold">{faNumber(profitReport.totals.delivered_orders)}</div></div>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="table-base min-w-[650px]">
              <thead><tr><th>{profitGroupBy === 'day' ? 'روز' : 'ماه'}</th><th>تعداد سفارش</th><th>درآمد</th><th>هزینه مواد</th><th>سود ناخالص</th></tr></thead>
              <tbody>{profitReport.series.map((row) => <tr key={row.period}>
                <td>{new Date(row.period + (profitGroupBy === 'month' ? '-01' : '') + 'T12:00:00').toLocaleDateString('fa-IR', profitGroupBy === 'month' ? { year: 'numeric', month: 'long' } : { year: 'numeric', month: '2-digit', day: '2-digit' })}</td>
                <td>{faNumber(row.delivered_orders)}</td>
                <td>{toman(row.revenue)}</td>
                <td>{toman(row.material_cost)}</td>
                <td className="font-semibold">{toman(row.gross_profit_before_overheads)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500">{profitReport.note}</p>
        </>}
      </section>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">گزارش تجمیعی مواد مصرفی</h2>
            <p className="mt-1 text-xs text-gray-500">مصرف واقعی مواد و کالاهایی که هنگام تحویل سفارش از انبار خارج شده‌اند.</p>
          </div>
          <button type="button" className="btn-primary disabled:opacity-50" disabled={consumptionLoading || !profitFrom || !profitTo || profitFrom > profitTo} onClick={() => void loadConsumptionSummary()}>
            {consumptionLoading ? 'در حال تهیه گزارش…' : 'تهیه گزارش مواد مصرفی'}
          </button>
        </div>
        {consumptionReport && <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">تعداد کالا و مواد</div><div className="mt-1 font-bold">{faNumber(consumptionReport.totals.products_count)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">تعداد سفارش‌های مرتبط</div><div className="mt-1 font-bold">{faNumber(consumptionReport.totals.orders_count)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">هزینه مواد بر اساس FIFO</div><div className="mt-1 font-bold">{toman(consumptionReport.totals.material_cost)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">تعداد دفعات خروج از انبار</div><div className="mt-1 font-bold">{faNumber(consumptionReport.lines.reduce((sum, line) => sum + line.issue_count, 0))}</div></div>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="table-base min-w-[700px]">
              <thead><tr><th>کالا یا ماده مصرفی</th><th>مقدار مصرف‌شده</th><th>واحد پایه</th><th>هزینه FIFO</th><th>تعداد سفارش</th><th>دفعات خروج</th></tr></thead>
              <tbody>
                {consumptionReport.lines.length === 0
                  ? <tr><td colSpan={6} className="py-6 text-center text-sm text-gray-500">در این بازه خروج انبار مرتبط با سفارش تحویل‌شده ثبت نشده است.</td></tr>
                  : consumptionReport.lines.map((line) => <tr key={line.product_id}>
                    <td className="font-medium">{line.product_name}</td>
                    <td>{faNumber(line.quantity_base)}</td>
                    <td>{line.unit}</td>
                    <td>{toman(line.material_cost)}</td>
                    <td>{faNumber(line.orders_count)}</td>
                    <td>{faNumber(line.issue_count)}</td>
                  </tr>)}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500">{consumptionReport.note}</p>
        </>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">گزارش گردش و مانده مواد اولیه</h2>
            <p className="mt-1 text-xs text-gray-500">مانده اول دوره + ورود − خروج = مانده پایان دوره؛ بر اساس گردش‌های ثبت‌شده انبار.</p>
          </div>
          <button type="button" className="btn-primary disabled:opacity-50" disabled={movementLoading || !profitFrom || !profitTo || profitFrom > profitTo} onClick={() => void loadInventoryMovementSummary()}>
            {movementLoading ? 'در حال تهیه گزارش…' : 'تهیه گزارش گردش انبار'}
          </button>
        </div>
        {movementReport && <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">تعداد کالاها</div><div className="mt-1 font-bold">{faNumber(movementReport.totals.products_count)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">مجموع ورودی</div><div className="mt-1 font-bold">{faNumber(movementReport.totals.incoming_quantity)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">مجموع خروجی</div><div className="mt-1 font-bold">{faNumber(movementReport.totals.outgoing_quantity)}</div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-xs text-gray-500">مانده پایان دوره</div><div className="mt-1 font-bold">{faNumber(movementReport.totals.closing_quantity)}</div></div>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="table-base min-w-[1050px]">
              <thead><tr><th>کالا / ماده</th><th>مانده اول دوره</th><th>ورودی</th><th>خروجی</th><th>مانده پایان دوره</th><th>حداقل موجودی</th><th>هزینه ورودی</th><th>بهای خروج</th><th>وضعیت</th></tr></thead>
              <tbody>
                {movementReport.lines.length === 0
                  ? <tr><td colSpan={9} className="py-6 text-center text-sm text-gray-500">برای این بازه کالایی ثبت نشده است.</td></tr>
                  : movementReport.lines.map((line) => <tr key={line.product_id}>
                    <td className="font-medium">{line.product_name}{line.sku ? <div className="text-xs text-gray-500" dir="ltr">{line.sku}</div> : null}</td>
                    <td>{faNumber(line.opening_quantity)} {line.unit}</td>
                    <td>{faNumber(line.incoming_quantity)} {line.unit}</td>
                    <td>{faNumber(line.outgoing_quantity)} {line.unit}</td>
                    <td className="font-semibold">{faNumber(line.closing_quantity)} {line.unit}</td>
                    <td>{faNumber(line.min_stock)} {line.unit}</td>
                    <td>{toman(line.incoming_cost)}</td>
                    <td>{toman(line.outgoing_cost)}</td>
                    <td><span className={line.below_minimum ? 'text-red-600 font-medium' : 'text-emerald-700'}>{line.below_minimum ? 'کمتر از حداقل' : 'مناسب'}</span></td>
                  </tr>)}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500">{movementReport.note}</p>
        </>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">فهرست سفارش‌ها</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setFilter('UPCOMING')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'UPCOMING' ? 'bg-brand-600 text-white' : 'bg-white text-gray-700 border'}`}>امروز و آینده</button>
            <button type="button" onClick={() => setFilter('TODAY')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'TODAY' ? 'bg-brand-600 text-white' : 'bg-white text-gray-700 border'}`}>فقط امروز</button>
            <button type="button" onClick={() => setFilter('TOMORROW')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'TOMORROW' ? 'bg-brand-600 text-white' : 'bg-white text-gray-700 border'}`}>فقط فردا</button>
            <button type="button" onClick={() => setFilter('ALL')} className={`rounded-lg px-3 py-2 text-sm ${filter === 'ALL' ? 'bg-brand-600 text-white' : 'bg-white text-gray-700 border'}`}>همه سفارش‌ها</button>
          </div>
        </div>
        <div className="card overflow-x-auto p-0">
          {loading ? <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div> : visibleOrders.length === 0 ? <EmptyState message="برای این بازه سفارشی ثبت نشده است." /> : (
            <table className="table-base min-w-[1050px]">
              <thead><tr><th>موعد سفارش</th><th>شماره</th><th>مشتری</th><th>نوع و شرح</th><th>مبلغ کل</th><th>بیعانه</th><th>مانده</th><th>وضعیت و اقدام</th></tr></thead>
              <tbody>{visibleOrders.map((order) => {
                const received = Number(order.received_amount || 0);
                const remaining = Math.max(0, Number(order.total_amount) - received);
                return (
                  <Fragment key={order.id}>
                    <tr>
                      <td className="whitespace-nowrap">{orderDate(order.scheduled_at)}</td>
                      <td dir="ltr" className="font-mono text-xs">{order.order_no}</td>
                      <td>{order.customer_name}<div className="text-xs text-gray-500" dir="ltr">{order.customer_phone || '—'}</div></td>
                      <td>
                        {serviceTypes.find((x) => x.value === order.service_type)?.label || order.service_type}
                        <div className="text-xs text-gray-500">{order.title}</div>
                        {order.items?.length ? <div className="mt-1 space-y-1 text-[11px] text-gray-600">
                          {order.items.map((item) => <div key={item.id} className="flex items-center gap-2"><span>• {item.product.name}: {faNumber(Number(item.quantity))} {item.unit.symbol || item.unit.name}{item.description ? ' · ' + item.description : ''}</span>{(order.status === 'REGISTERED' || order.status === 'IN_PROGRESS') && <button type="button" className="text-[11px] text-red-600 underline" onClick={() => void removeOrderItem(order, item)}>حذف</button>}</div>)}
                        </div> : <div className="mt-1 text-[11px] text-gray-400">اقلام مصرفی ثبت نشده</div>}
                      </td>
                      <td>{toman(Number(order.total_amount))}</td>
                      <td>
                        {toman(received)}
                        {Number(order.deposit_amount) > 0 && <div className="mt-1 text-[11px] text-amber-700">ثبت قدیمی بدون رسید: {toman(Number(order.deposit_amount))}</div>}
                        {order.payments?.map((payment) => <div key={payment.id} className="mt-1 text-[11px] text-gray-500">{payment.payment_method === 'CARD' ? 'کارت' : 'نقدی'} · {toman(Number(payment.amount))} · {orderDate(payment.created_at)}</div>)}
                      </td>
                      <td>{toman(remaining)}</td>
                      <td>
                        <div className="flex flex-col items-start gap-2">
                          <span className={'rounded-full px-2 py-1 text-xs ' + statusStyles[order.status]}>{statusLabels[order.status]}</span>
                          {order.status !== 'DELIVERED' && order.status !== 'CANCELED' && <select aria-label="تغییر وضعیت سفارش" className="input-base max-w-44 text-xs" value={order.status} onChange={(e) => void changeStatus(order, e.target.value as OrderStatus)}>
                            <option value="REGISTERED" disabled={order.status !== 'REGISTERED'}>ثبت‌شده</option><option value="IN_PROGRESS" disabled={order.status !== 'REGISTERED' && order.status !== 'IN_PROGRESS'}>در حال آماده‌سازی</option><option value="READY" disabled={order.status !== 'IN_PROGRESS' && order.status !== 'READY'}>آماده تحویل</option><option value="DELIVERED" disabled={order.status !== 'READY'}>تحویل‌شده (پس از آماده‌شدن)</option><option value="CANCELED">لغوشده</option>
                          </select>}
                          <button type="button" className="btn-secondary text-xs" onClick={() => void toggleCostSummary(order)}>{costSummaryOrderId === order.id ? 'بستن گزارش هزینه' : 'گزارش هزینه و مصرف'}</button>
                          {order.status === 'REGISTERED' || order.status === 'IN_PROGRESS' ? <button type="button" className="btn-secondary text-xs" onClick={() => openItemForm(order)}>افزودن اقلام</button> : null}
                          {remaining > 0 && order.status !== 'DELIVERED' && order.status !== 'CANCELED' && <button type="button" className="btn-secondary text-xs" onClick={() => openPaymentForm(order)}>ثبت دریافت وجه</button>}
                        </div>
                      </td>
                    </tr>
                    {costSummaryOrderId === order.id && <tr>
                      <td colSpan={8} className="bg-emerald-50/50 p-4">
                        {costSummaryLoadingId === order.id ? <div className="py-4 text-center text-sm text-gray-600">در حال محاسبه گزارش هزینه...</div> : costSummaryByOrder[order.id] ? (() => {
                          const report = costSummaryByOrder[order.id];
                          return <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="font-bold text-gray-900">گزارش مواد مصرفی و بهای سفارش {order.order_no}</h3>
                              <span className="text-xs text-gray-500">مبنای محاسبه: خروج واقعی انبار به روش FIFO</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                              <div className="rounded-lg bg-white p-3"><div className="text-xs text-gray-500">هزینه مواد</div><div className="mt-1 font-bold">{toman(report.totals.material_cost)}</div></div>
                              <div className="rounded-lg bg-white p-3"><div className="text-xs text-gray-500">درآمد ثبت‌شده</div><div className="mt-1 font-bold">{report.totals.revenue === null ? 'پس از تحویل' : toman(report.totals.revenue)}</div></div>
                              <div className="rounded-lg bg-white p-3"><div className="text-xs text-gray-500">سود ناخالص قبل از هزینه‌های جانبی</div><div className="mt-1 font-bold">{report.totals.gross_profit_before_overheads === null ? 'پس از تحویل محاسبه می‌شود' : toman(report.totals.gross_profit_before_overheads)}</div></div>
                              <div className="rounded-lg bg-white p-3"><div className="text-xs text-gray-500">مانده دریافتی مشتری</div><div className="mt-1 font-bold">{toman(report.order.remaining_amount)}</div></div>
                            </div>
                            <div className="overflow-x-auto rounded-lg bg-white">
                              <table className="table-base min-w-[700px]">
                                <thead><tr><th>ماده مصرفی</th><th>مقدار</th><th>وضعیت مصرف</th><th>بهای FIFO</th><th>جزئیات بچ‌های انبار</th></tr></thead>
                                <tbody>{report.lines.map((line) => <tr key={line.item_id}>
                                  <td>{line.product_name}{line.description ? <div className="text-xs text-gray-500">{line.description}</div> : null}</td>
                                  <td>{faNumber(line.quantity)} {line.unit}</td>
                                  <td>{line.consumed ? 'مصرف و ثبت شده' : 'هنوز از انبار کسر نشده'}</td>
                                  <td>{line.consumed ? toman(line.total_cost) : '—'}</td>
                                  <td>{line.allocations.length ? line.allocations.map((allocation) => <div key={allocation.batch_id} className="text-xs">بچ {allocation.batch_id.slice(0, 8)} · {faNumber(allocation.quantity_base)} واحد پایه · {toman(allocation.total_cost)}</div>) : '—'}</td>
                                </tr>)}</tbody>
                              </table>
                            </div>
                            <p className="text-xs text-gray-500">{report.note}</p>
                          </div>;
                        })() : null}
                      </td>
                    </tr>}
                    {itemTargetId === order.id && <tr>
                      <td colSpan={8} className="bg-blue-50/60 p-3">
                        {products.length === 0 ? <div className="text-sm text-gray-600">ابتدا کالاها و واحد پایه آن‌ها را در بخش کالاهای فروشگاه تعریف کنید.</div> : (
                          <form onSubmit={(event) => void addOrderItem(event, order)} className="grid grid-cols-1 gap-3 md:grid-cols-4">
                            <label className="field-label">کالا یا ماده مصرفی<select required className="input-base mt-1" value={itemForm.product_id} onChange={(e) => void selectItemProduct(e.target.value)}>
                              {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.base_unit?.symbol || product.base_unit?.name || 'واحد پایه'}</option>)}
                            </select></label>
                            <label className="field-label">واحد مصرف<select required className="input-base mt-1" value={itemForm.unit_id} disabled={itemUnitsLoading || itemUnits.length === 0} onChange={(e) => setItemForm((v) => ({ ...v, unit_id: e.target.value }))}>
                              {itemUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name} {unit.symbol ? '· ' + unit.symbol : ''}</option>)}
                            </select></label>
                            <label className="field-label">مقدار<input required className="input-base mt-1" type="number" min="0.001" max="999999999" step="0.001" value={itemForm.quantity} onChange={(e) => setItemForm((v) => ({ ...v, quantity: e.target.value }))} /></label>
                            <label className="field-label md:col-span-2">توضیح (اختیاری)<input className="input-base mt-1" maxLength={1000} value={itemForm.description} onChange={(e) => setItemForm((v) => ({ ...v, description: e.target.value }))} /></label>
                            <div className="text-xs text-gray-600 md:col-span-4">فقط واحد پایه یا واحدی که برای این کالا به‌عنوان «واحد مصرف» تعریف شده قابل انتخاب است. مقدار به واحد پایه تبدیل و ذخیره می‌شود؛ موجودی انبار هنوز کسر نمی‌شود.</div>
                            <div className="flex gap-2 md:col-span-4">
                              <button type="submit" disabled={itemSaving || itemUnitsLoading || !itemForm.product_id || !itemForm.unit_id} className="btn-primary disabled:opacity-50">{itemSaving ? 'در حال ثبت…' : 'ثبت قلم سفارش'}</button>
                              <button type="button" disabled={itemSaving} className="btn-secondary" onClick={() => setItemTargetId('')}>انصراف</button>
                            </div>
                          </form>
                        )}
                      </td>
                    </tr>}
                    {paymentTargetId === order.id && <tr>
                      <td colSpan={8} className="bg-gray-50 p-3">
                        <form onSubmit={(event) => void recordPayment(event, order)} className="grid grid-cols-1 gap-3 md:grid-cols-4">
                          <label className="field-label">مبلغ دریافتی (تومان)<input className="input-base mt-1" type="number" min="1" max={remaining} step="1" required value={paymentForm.amount} onChange={(e) => setPaymentForm((v) => ({ ...v, amount: e.target.value }))} /></label>
                          <label className="field-label">روش دریافت<select className="input-base mt-1" value={paymentForm.payment_method} onChange={(e) => setPaymentForm((v) => ({ ...v, payment_method: e.target.value as 'CASH' | 'CARD' }))}><option value="CASH">نقدی</option><option value="CARD">کارت‌خوان / کارت به کارت</option></select></label>
                          <label className="field-label">شماره پیگیری (اختیاری)<input className="input-base mt-1" maxLength={100} value={paymentForm.reference_no} onChange={(e) => setPaymentForm((v) => ({ ...v, reference_no: e.target.value }))} /></label>
                          <label className="field-label">توضیحات (اختیاری)<input className="input-base mt-1" maxLength={500} value={paymentForm.description} onChange={(e) => setPaymentForm((v) => ({ ...v, description: e.target.value }))} /></label>
                          <div className="flex gap-2 md:col-span-4">
                            <button type="submit" disabled={paymentSaving} className="btn-primary disabled:opacity-50">{paymentSaving ? 'در حال ثبت…' : 'ثبت دریافت و سند حسابداری'}</button>
                            <button type="button" disabled={paymentSaving} className="btn-secondary" onClick={() => { setPaymentTargetId(''); setPaymentKey(''); }}>انصراف</button>
                          </div>
                        </form>
                      </td>
                    </tr>}
                  </Fragment>
                );
              })}</tbody>
            </table>
          )}
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">بروزرسانی سفارش‌ها</button>
      </section>
    </div>
  );
}
