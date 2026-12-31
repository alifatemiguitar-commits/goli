'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, tokenStore } from '@/lib/api';

interface NavItem {
  href?: string;
  label: string;
  feature?: string;
  icon: string;
  permission?: string;
  disabled?: boolean;
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'گلخانه',
    items: [
      { href: '/app/greenhouses', label: 'مدیریت گلخانه', icon: '🏡', feature: 'greenhouses.enabled' },
    ],
  },
  {
    group: 'فروشگاه‌های عمده گل و گیاه',
    items: [
      { href: '/app/products', label: 'محصولات', icon: '🌷', feature: 'products.enabled' },
      { href: '/app/stock-ins', label: 'ثبت ورود گل', icon: '📥', feature: 'stockin.enabled' },
      { href: '/app/inventory', label: 'موجودی انبار', icon: '📦', feature: 'inventory.enabled' },
    ],
  },
  {
    group: 'گلفروشی',
    items: [
      { href: '/app/dashboard', label: 'داشبورد', icon: '📊' },
      { label: 'تیکت‌های پشتیبانی', icon: '🎫', disabled: true },
      { href: '/app/florist-categories', label: 'دسته‌بندی کالاها', icon: '🗂️', feature: 'stockin.enabled' },
      { href: '/app/florist-products', label: 'محصولات انبار گلفروشی', icon: '🪴', feature: 'stockin.enabled' },
      { href: '/app/florist-cut-flowers', label: 'ثبت ورود گل‌های شاخه‌بریده', icon: '🌹', feature: 'stockin.enabled' },
      { href: '/app/florist-potted-plants', label: 'ثبت ورودی گلدان و گل‌های آپارتمانی', icon: '🪴', feature: 'stockin.enabled' },
      { href: '/app/florist-bases-boxes', label: 'ثبت ورود پایه‌ها و باکس‌ها', icon: '🎁', feature: 'stockin.enabled' },
      { href: '/app/inventory', label: 'موجودی انبار', icon: '📦', feature: 'inventory.enabled' },
      { href: '/app/florist-sales', label: 'فروش', icon: '🛍️', feature: 'sales.enabled' },
      { href: '/app/florist-orders', label: 'سفارش‌ها و خدمات گل‌آرایی', icon: '💐', feature: 'sales.enabled' },
      { href: '/app/card-readers', label: 'کارتخوان و کارت', icon: '💳', feature: 'cardreaders.enabled' },
      { href: '/app/customers', label: 'مشتریان', icon: '👥', feature: 'allcustomers.enabled' },
      { label: 'حسابداری', icon: '🧮', disabled: true },
      { href: '/app/reports', label: 'گزارش', icon: '📈', feature: 'reports.basic' },
    ],
  },
  {
    group: 'مدیریت حساب گلخانه',
    items: [
      { label: 'سیستم', icon: '🖥️', disabled: true },
      { label: 'تنظیمات', icon: '⚙️', disabled: true },
      { href: '/app/settings/users', label: 'کاربران و دسترسی', icon: '👥' },
      { href: '/app/billing', label: 'اشتراک و پرداخت', icon: '⭐' },
    ],
  },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [features, setFeatures] = useState<Record<string, string>>({});
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadSession = async () => {
      if (!tokenStore.access) {
        router.replace('/auth/login');
        return;
      }

      setUser(tokenStore.user);
      setFeatures(tokenStore.features);

      try {
        // Registration does not return feature flags; /auth/me is the
        // authoritative source for the current tenant's resolved features.
        const profile = await api<{ features?: Record<string, string> }>('/auth/me');
        if (!cancelled && profile.features) {
          tokenStore.features = profile.features;
          setFeatures(profile.features);
        }
      } catch {
        // Keep the last cached feature snapshot if the profile endpoint is
        // temporarily unavailable. The API client handles expired sessions.
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!ready) return null;

  const visible = (item: NavItem) => !item.feature || features[item.feature] === 'true';

  const logout = () => {
    const rt = tokenStore.refresh;
    if (rt) {
      // Use the shared API client so the configured fallback API URL and
      // response handling stay consistent with the rest of the application.
      void api('/auth/logout', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ refreshToken: rt }),
      }).catch(() => {});
    }
    tokenStore.clear();
    router.replace('/auth/login');
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-gray-100 px-5 py-4">
        <div className="font-bold text-brand-700">🌿 گل‌یار</div>
        {user && <div className="mt-1 truncate text-xs text-gray-400">{user.tenant?.storeName ?? user.displayName}</div>}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((g) => {
          const items = g.items.filter(visible);
          if (items.length === 0) return null;
          return (
            <div key={g.group} className="mb-4">
              <div className="mb-1 px-2 text-[11px] font-semibold text-gray-400">{g.group}</div>
              {items.map((item) => {
                const active = Boolean(item.href && (pathname === item.href || pathname.startsWith(item.href + '/')));
                const className = `mb-0.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                  item.disabled
                    ? 'cursor-not-allowed text-gray-400'
                    : active
                      ? 'bg-brand-50 font-medium text-brand-700'
                      : 'text-gray-600 hover:bg-gray-50'
                }`;

                if (item.disabled || !item.href) {
                  return (
                    <div key={item.label} aria-disabled="true" title="این بخش هنوز فعال نشده است" className={className}>
                      <span>{item.icon}</span>
                      <span>{item.label}</span>
                      <span className="mr-auto text-[10px] text-gray-400">به‌زودی</span>
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={className}
                  >
                    <span>{item.icon}</span>
                    {item.label}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-gray-100 p-3">
        <button onClick={logout} className="btn-ghost w-full text-sm text-red-600 hover:bg-red-50">
          خروج از حساب
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* سایدبار دسکتاپ */}
      <aside className="hidden w-64 shrink-0 border-l border-gray-200 bg-white lg:block">{sidebar}</aside>

      {/* منوی موبایل */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setMenuOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-64 bg-white shadow-xl">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 lg:hidden">
          <button onClick={() => setMenuOpen(true)} className="btn-ghost px-2 py-1 text-lg">☰</button>
          <div className="font-bold text-brand-700">🌿 گل‌یار</div>
        </header>
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
