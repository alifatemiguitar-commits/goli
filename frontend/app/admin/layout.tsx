'use client';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const TOKEN_KEY = 'admin_token';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    if (isLoginPage) {
      setReady(true);
      return;
    }
    if (!localStorage.getItem(TOKEN_KEY)) {
      router.replace('/admin/login');
      return;
    }
    setReady(true);
  }, [isLoginPage, router]);

  if (isLoginPage) return <>{children}</>;
  if (!ready) return null;

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    router.replace('/admin/login');
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      <aside className="w-56 shrink-0 bg-gray-900 text-gray-300">
        <div className="border-b border-gray-800 px-5 py-4 font-bold text-white">🛡️ پنل مدیرکل</div>
        <nav className="p-3">
          {[
            { href: '/admin/tenants', label: 'فروشگاه‌ها', icon: '🏪' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`mb-1 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                pathname.startsWith(item.href) ? 'bg-gray-800 font-medium text-white' : 'hover:bg-gray-800/50'
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="absolute bottom-0 w-56 border-t border-gray-800 p-3">
          <button onClick={logout} className="w-full rounded-lg px-3 py-2 text-sm text-red-400 hover:bg-gray-800">
            خروج
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-6">{children}</main>
    </div>
  );
}
