'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiRequestError, faNumber, toman } from '@/lib/api';
import { Alert, PageHeader, Spinner, StatCard } from '@/components/ui';

type Period = 'daily' | 'weekly' | 'monthly' | 'custom';
type ReportTab = 'overview' | 'insights' | 'products' | 'orders';
type Sale = {
  id: string;
  sale_no: string;
  sale_date: string;
  status: string;
  total_amount: string | number;
  decoration_fee?: string | number;
  items?: Array<{ id: string; product?: { name?: string }; quantity?: string | number }>;
};
type ProfitReport = {
  totals: { revenue: number; material_cost: number; gross_profit_before_overheads: number; delivered_orders: number };
  series: Array<{ period: string; revenue: number; material_cost: number; gross_profit_before_overheads: number; delivered_orders: number }>;
  note?: string;
};
type ConsumptionReport = {
  totals: { products_count: number; quantity_base: number; material_cost: number; orders_count: number };
  lines: Array<{ product_id: string; product_name: string; unit: string; quantity_base: number; material_cost: number; orders_count: number; issue_count: number }>;
  note?: string;
};
type MovementReport = {
  totals: { products_count: number; incoming_cost: number; outgoing_cost: number };
  lines: Array<{ product_id: string; product_name: string; sku?: string | null; unit: string; min_stock: number; opening_quantity: number; incoming_quantity: number; outgoing_quantity: number; closing_quantity: number; incoming_cost: number; outgoing_cost: number; below_minimum: boolean }>;
  note?: string;
};
type ChartPoint = { key: string; label: string; sales: number; orders: number; cost: number };

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function shiftDate(value: string, days: number) {
  const date = new Date(value + 'T12:00:00');
  date.setDate(date.getDate() + days);
  return dateKey(date);
}
function monthStart(value: string) {
  const date = new Date(value + 'T12:00:00');
  date.setDate(1);
  return dateKey(date);
}
function periodKey(value: string, period: Period) {
  if (period === 'monthly') return value.slice(0, 7);
  if (period === 'weekly') {
    const date = new Date(value + 'T12:00:00');
    const day = (date.getDay() + 6) % 7;
    date.setDate(date.getDate() - day);
    return dateKey(date);
  }
  return value;
}
function periodLabel(value: string, period: Period) {
  const date = new Date((period === 'monthly' ? value + '-01' : value) + 'T12:00:00');
  return date.toLocaleDateString('fa-IR', period === 'monthly'
    ? { year: 'numeric', month: 'short' }
    : { month: 'short', day: 'numeric' });
}
function asDate(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}

export default function FloristReportsPage() {
  const [period, setPeriod] = useState<Period>('monthly');
  const [tab, setTab] = useState<ReportTab>('overview');
  const [today] = useState(() => dateKey(new Date()));
  const [from, setFrom] = useState(() => monthStart(dateKey(new Date())));
  const [to, setTo] = useState(() => dateKey(new Date()));
  const [sales, setSales] = useState<Sale[]>([]);
  const [profit, setProfit] = useState<ProfitReport | null>(null);
  const [consumption, setConsumption] = useState<ConsumptionReport | null>(null);
  const [movement, setMovement] = useState<MovementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const choosePeriod = (next: Period) => {
    const end = today;
    setPeriod(next);
    if (next === 'daily') { setFrom(end); setTo(end); }
    else if (next === 'weekly') { setFrom(shiftDate(end, -6)); setTo(end); }
    else if (next === 'monthly') { setFrom(monthStart(end)); setTo(end); }
  };

  const load = useCallback(async () => {
    if (!from || !to || from > to) {
      setError('بازهٔ تاریخ را درست انتخاب کنید.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const dayCount = Math.floor((new Date(to + 'T12:00:00').getTime() - new Date(from + 'T12:00:00').getTime()) / 86400000) + 1;
      const groupBy = period === 'monthly' || dayCount > 366 ? 'month' : 'day';
      const [salesData, profitData, consumptionData, movementData] = await Promise.all([
        api<Sale[]>('/little-store/sales'),
        api<ProfitReport>(`/little-store/orders/profit-summary?from=${from}&to=${to}&groupBy=${groupBy}`),
        api<ConsumptionReport>(`/little-store/orders/consumption-summary?from=${from}&to=${to}`),
        api<MovementReport>(`/little-store/inventory/movement-summary?from=${from}&to=${to}`),
      ]);
      setSales(salesData.filter((sale) => sale.status === 'POSTED' && asDate(sale.sale_date) >= from && asDate(sale.sale_date) <= to));
      setProfit(profitData);
      setConsumption(consumptionData);
      setMovement(movementData);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'بارگذاری گزارش‌ها انجام نشد.');
      setProfit(null);
      setConsumption(null);
      setMovement(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, period]);

  useEffect(() => { void load(); }, [load]);

  const floristSalesTotal = useMemo(
    () => sales.reduce((sum, sale) => sum + Number(sale.total_amount || 0), 0),
    [sales],
  );
  const floristInvoiceCount = sales.length;
  const orderRevenue = profit?.totals.revenue ?? 0;
  const orderProfit = profit?.totals.gross_profit_before_overheads ?? 0;
  const combinedRevenue = floristSalesTotal + orderRevenue;

  const chartPoints = useMemo<ChartPoint[]>(() => {
    const buckets = new Map<string, ChartPoint>();
    const getBucket = (key: string) => {
      if (!buckets.has(key)) buckets.set(key, { key, label: periodLabel(key, period), sales: 0, orders: 0, cost: 0 });
      return buckets.get(key)!;
    };
    for (const sale of sales) {
      const key = periodKey(asDate(sale.sale_date), period);
      getBucket(key).sales += Number(sale.total_amount || 0);
    }
    for (const row of profit?.series ?? []) {
      const key = period === 'weekly' ? periodKey(row.period, 'weekly') : row.period;
      const bucket = getBucket(key);
      bucket.orders += row.revenue;
      bucket.cost += row.material_cost;
    }
    return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [sales, profit, period]);

  const insights = useMemo(() => {
    const items: Array<{ tone: 'good' | 'warn' | 'info'; title: string; detail: string }> = [];
    if (profit && profit.totals.revenue > 0) {
      const ratio = profit.totals.material_cost / profit.totals.revenue;
      const margin = profit.totals.gross_profit_before_overheads / profit.totals.revenue;
      items.push({
        tone: ratio > 0.6 ? 'warn' : 'good',
        title: ratio > 0.6 ? 'سهم هزینه مواد اولیه بالاست' : 'هزینه مواد اولیه در محدوده قابل‌قبول است',
        detail: `هزینه مواد اولیه ${faNumber(Math.round(ratio * 100))}٪ از درآمد سفارش‌های تحویل‌شده است؛ سود ناخالص پیش از هزینه‌های سربار ${faNumber(Math.round(margin * 100))}٪ برآورد می‌شود.`,
      });
    } else {
      items.push({ tone: 'info', title: 'دادهٔ کافی برای تحلیل سود سفارش‌ها وجود ندارد', detail: 'پس از ثبت و تحویل سفارش‌های گل‌آرایی و ثبت بهای مصرف مواد، تحلیل سود نمایش داده می‌شود.' });
    }
    const lowStock = movement?.lines.filter((line) => line.below_minimum) ?? [];
    if (lowStock.length) {
      items.push({ tone: 'warn', title: `${faNumber(lowStock.length)} کالا زیر حداقل موجودی هستند`, detail: lowStock.slice(0, 4).map((line) => line.product_name).join('، ') + (lowStock.length > 4 ? ' و موارد دیگر' : '') + '؛ موجودی این اقلام را بررسی کنید.' });
    } else if (movement) {
      items.push({ tone: 'good', title: 'کالای زیر حداقل موجودی شناسایی نشد', detail: 'بر اساس حداقل موجودی تعریف‌شده برای کالاها، موردی نیازمند هشدار نیست.' });
    }
    const top = consumption?.lines.slice().sort((a, b) => b.material_cost - a.material_cost)[0];
    if (top) items.push({ tone: 'info', title: `بیشترین هزینهٔ مصرف مربوط به «${top.product_name}» است`, detail: `هزینه ثبت‌شده برای این کالا ${toman(top.material_cost)} و مقدار مصرف ${faNumber(top.quantity_base)} ${top.unit} در سفارش‌های تحویل‌شده است.` });
    if (sales.length) items.push({ tone: 'info', title: 'عملکرد فروش فاکتوری', detail: `در بازه انتخابی ${faNumber(floristInvoiceCount)} فاکتور نهایی به مبلغ ${toman(floristSalesTotal)} ثبت شده است. این مبلغ جدا از درآمد سفارش‌های خدماتی نمایش داده می‌شود.` });
    return items;
  }, [profit, movement, consumption, sales, floristInvoiceCount, floristSalesTotal]);

  const maxChart = Math.max(1, ...chartPoints.map((point) => point.sales + point.orders));
  const lowStockCount = movement?.lines.filter((line) => line.below_minimum).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader title="گزارش و تحلیل گلفروشی" subtitle="گزارش فروش، سفارش‌های گل‌آرایی، مصرف مواد و وضعیت موجودی" />
      <section className="card space-y-4">
        <div className="flex flex-wrap gap-2">
          {([
            ['daily', 'روزانه'], ['weekly', 'هفتگی'], ['monthly', 'ماهانه'], ['custom', 'بازه دلخواه'],
          ] as Array<[Period, string]>).map(([value, label]) => (
            <button key={value} type="button" onClick={() => choosePeriod(value)} className={`btn text-sm ${period === value ? 'bg-brand-700 text-white' : 'bg-gray-100 text-gray-600'}`}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div><label className="label">از تاریخ</label><input className="input" type="date" dir="ltr" value={from} onChange={(e) => { setPeriod('custom'); setFrom(e.target.value); }} /></div>
          <div><label className="label">تا تاریخ</label><input className="input" type="date" dir="ltr" value={to} onChange={(e) => { setPeriod('custom'); setTo(e.target.value); }} /></div>
          <button type="button" onClick={() => void load()} disabled={loading} className="btn-primary">{loading ? 'در حال دریافت…' : 'نمایش گزارش'}</button>
        </div>
      </section>

      <div className="flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        {([
          ['overview', 'نمای کلی'], ['insights', 'تحلیل هوشمند'], ['products', 'ریز کالاها و انبار'], ['orders', 'ریز سفارش‌ها'],
        ] as Array<[ReportTab, string]>).map(([value, label]) => (
          <button key={value} type="button" onClick={() => setTab(value)} className={`btn whitespace-nowrap text-sm ${tab === value ? 'bg-white shadow-sm' : 'text-gray-500'}`}>{label}</button>
        ))}
      </div>

      {error && <Alert kind="error">{error}</Alert>}
      {loading && <div className="flex justify-center py-12"><Spinner className="text-brand-600" /></div>}

      {!loading && profit && movement && consumption && tab === 'overview' && <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="فروش فاکتوری گلفروشی" value={toman(floristSalesTotal)} hint={`${faNumber(floristInvoiceCount)} فاکتور نهایی`} />
          <StatCard label="درآمد سفارش‌های تحویل‌شده" value={toman(orderRevenue)} hint={`${faNumber(profit.totals.delivered_orders)} سفارش`} />
          <StatCard label="سود ناخالص سفارش‌ها" value={toman(orderProfit)} hint="پیش از هزینه‌های سربار" />
          <StatCard label="کل درآمد ثبت‌شده" value={toman(combinedRevenue)} hint="فاکتورهای فروش + سفارش‌های تحویل‌شده" />
        </div>
        <section className="card space-y-4">
          <div><h2 className="font-bold">روند فروش و سفارش‌های خدماتی</h2><p className="mt-1 text-xs text-gray-500">مبالغ به تومان؛ درآمد سفارش خدماتی هنگام تحویل شناسایی می‌شود.</p></div>
          {chartPoints.length === 0 ? <p className="py-8 text-center text-sm text-gray-400">در این بازه داده‌ای برای نمودار وجود ندارد.</p> : <div className="space-y-3">
            {chartPoints.map((point) => <div key={point.key} className="grid grid-cols-[76px_1fr] items-center gap-3">
              <span className="text-xs text-gray-500">{point.label}</span>
              <div className="space-y-1">
                <div className="flex h-3 overflow-hidden rounded-full bg-gray-100">
                  <div className="bg-brand-600" style={{ width: `${point.sales / maxChart * 100}%` }} title="فروش فاکتوری" />
                  <div className="bg-amber-400" style={{ width: `${point.orders / maxChart * 100}%` }} title="سفارش‌های خدماتی" />
                </div>
                <div className="flex flex-wrap gap-x-3 text-[11px] text-gray-500"><span>فروش: {toman(point.sales)}</span><span>خدمات: {toman(point.orders)}</span></div>
              </div>
            </div>)}
          </div>}
          <div className="flex flex-wrap gap-4 border-t border-gray-100 pt-3 text-xs text-gray-600"><span>🟩 فروش فاکتوری</span><span>🟨 سفارش‌های خدماتی</span></div>
        </section>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="card"><h2 className="mb-3 font-bold">مصرف مواد سفارش‌ها</h2><div className="grid grid-cols-2 gap-3"><StatCard label="هزینه مواد" value={toman(consumption.totals.material_cost)} /><StatCard label="تعداد سفارش" value={faNumber(consumption.totals.orders_count)} /></div><p className="mt-3 text-xs leading-6 text-gray-500">این بخش فقط مصرف ثبت‌شده برای سفارش‌های خدماتی را پوشش می‌دهد.</p></section>
          <section className="card"><h2 className="mb-3 font-bold">وضعیت انبار</h2><div className="grid grid-cols-2 gap-3"><StatCard label="تعداد کالا" value={faNumber(movement.totals.products_count)} /><StatCard label="زیر حداقل موجودی" value={faNumber(lowStockCount)} /></div><p className="mt-3 text-xs leading-6 text-gray-500">ورودی: {toman(movement.totals.incoming_cost)} — خروجی: {toman(movement.totals.outgoing_cost)}</p></section>
        </div>
      </>}

      {!loading && tab === 'insights' && <section className="space-y-3">
        <div className="card"><h2 className="font-bold">تحلیل هوشمند عملکرد</h2><p className="mt-1 text-sm text-gray-500">جمع‌بندی خودکار بر اساس فروش‌های نهایی، سفارش‌های تحویل‌شده، بهای مواد و حداقل موجودی ثبت‌شده؛ این تحلیل جایگزین حسابداری هزینه‌های سربار نیست.</p></div>
        {insights.map((item, index) => <div key={index} className="card flex gap-3"><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.tone === 'warn' ? 'bg-amber-500' : item.tone === 'good' ? 'bg-emerald-500' : 'bg-sky-500'}`} /><div><h3 className="font-semibold">{item.title}</h3><p className="mt-1 text-sm leading-6 text-gray-600">{item.detail}</p></div></div>)}
      </section>}

      {!loading && movement && consumption && tab === 'products' && <div className="space-y-4">
        <section className="card overflow-x-auto p-0"><div className="p-4 font-bold">ریز مصرف مواد در سفارش‌های خدماتی</div><table className="table-base"><thead><tr><th>کالا</th><th>مقدار مصرف</th><th>تعداد سفارش</th><th>هزینه مواد</th></tr></thead><tbody>
          {consumption.lines.map((line) => <tr key={line.product_id}><td className="font-medium">{line.product_name}</td><td>{faNumber(line.quantity_base)} {line.unit}</td><td>{faNumber(line.orders_count)}</td><td className="font-semibold">{toman(line.material_cost)}</td></tr>)}
          {consumption.lines.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-gray-400">مصرفی برای سفارش‌های تحویل‌شده ثبت نشده است.</td></tr>}
        </tbody></table></section>
        <section className="card overflow-x-auto p-0"><div className="p-4 font-bold">ریز گردش موجودی کالاها</div><table className="table-base"><thead><tr><th>کالا</th><th>موجودی اول دوره</th><th>ورودی</th><th>خروجی</th><th>موجودی پایان دوره</th><th>وضعیت</th></tr></thead><tbody>
          {movement.lines.map((line) => <tr key={line.product_id}><td className="font-medium">{line.product_name}</td><td>{faNumber(line.opening_quantity)} {line.unit}</td><td>{faNumber(line.incoming_quantity)} {line.unit}</td><td>{faNumber(line.outgoing_quantity)} {line.unit}</td><td>{faNumber(line.closing_quantity)} {line.unit}</td><td>{line.below_minimum ? <span className="text-amber-700">زیر حداقل</span> : <span className="text-emerald-700">مناسب</span>}</td></tr>)}
          {movement.lines.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-gray-400">گردش موجودی ثبت نشده است.</td></tr>}
        </tbody></table></section>
      </div>}

      {!loading && profit && tab === 'orders' && <section className="card overflow-x-auto p-0"><div className="p-4 font-bold">عملکرد سفارش‌های گل‌آرایی</div><table className="table-base"><thead><tr><th>بازه</th><th>درآمد</th><th>هزینه مواد</th><th>سود ناخالص</th><th>تعداد سفارش</th></tr></thead><tbody>
        {profit.series.map((row) => <tr key={row.period}><td>{periodLabel(row.period, period === 'weekly' ? 'daily' : period)}</td><td>{toman(row.revenue)}</td><td>{toman(row.material_cost)}</td><td className="font-semibold">{toman(row.gross_profit_before_overheads)}</td><td>{faNumber(row.delivered_orders)}</td></tr>)}
        {profit.series.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-gray-400">سفارشی در این بازه تحویل نشده است.</td></tr>}
      </tbody></table><p className="p-4 text-xs leading-6 text-gray-500">{profit.note ?? 'سود ناخالص پیش از هزینه‌های سربار محاسبه شده است.'}</p></section>}

      {!loading && !error && !profit && <div className="card py-10 text-center text-gray-500">گزارشی برای نمایش وجود ندارد.</div>}
    </div>
  );
}
