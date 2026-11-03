import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-gray-100">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="text-lg font-bold text-brand-700">🌿 گل‌یار</div>
          <div className="flex items-center gap-3">
            <Link href="/pricing" className="text-sm text-gray-600 hover:text-gray-900">تعرفه‌ها</Link>
            <Link href="/auth/login" className="btn-secondary text-sm">ورود</Link>
            <Link href="/auth/register" className="btn-primary text-sm">شروع رایگان</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        <section className="relative overflow-hidden py-12 text-center lg:py-24">
          <div className="pointer-events-none absolute left-1/2 top-0 -z-0 h-64 w-64 -translate-x-1/2 rounded-full bg-brand-100/60 blur-3xl" />
          <h1 className="text-3xl font-black leading-relaxed text-gray-900 lg:text-5xl lg:leading-[1.6]">
            حسابداری فروشگاه گل و گیاه،
            <br />
            <span className="text-brand-600">ساده و آنلاین</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-gray-500 leading-8">
            مدیریت گلخانه‌ها، ثبت ورود و فروش، موجودی انبار خودکار، نسیه و چک مشتریان،
            و گزارش روزانه — همه در یک سامانهٔ ابری. بدون نصب، از هر جایی کار کنید.
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/auth/register" className="btn-primary px-8 py-3 text-base">
              ۷ روز رایگان شروع کنید
            </Link>
            <Link href="/pricing" className="btn-secondary px-8 py-3 text-base">مشاهده تعرفه‌ها</Link>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 pb-20 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: '🏡', title: 'مدیریت گلخانه‌ها', desc: 'ثبت ورود روزانهٔ گل از هر گلخانه و پیگیری موجودی' },
            { icon: '🧾', title: 'فاکتور فروش سریع', desc: 'ثبت فروش با پرداخت نقدی، کارتی، نسیه و چک' },
            { icon: '📦', title: 'موجودی خودکار', desc: 'موجودی انبار با هر ورود و فروش خودکار به‌روز می‌شود' },
            { icon: '📈', title: 'گزارش روزانه', desc: 'حسابداری روزانه، بستن صندوق و گزارش فروشندگان' },
          ].map((f) => (
            <div key={f.title} className="card text-center">
              <div className="text-3xl">{f.icon}</div>
              <h3 className="mt-3 font-bold">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-500">{f.desc}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-gray-100 py-6 text-center text-xs text-gray-400">
        گل‌یار — مدیریت فروش گل و گیاه — تمام حقوق محفوظ است
      </footer>
    </div>
  );
}
