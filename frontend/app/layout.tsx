import type { Metadata } from 'next';
import type { Viewport } from 'next';
import './globals.css';
import PwaRegister from '@/components/PwaRegister';

export const metadata: Metadata = {
  title: 'گل‌یار | مدیریت فروش گل و گیاه',
  description: 'مدیریت گلخانه، انبار، فروش و حسابداری — آنلاین و چندکاربره',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#16a34a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}<PwaRegister /></body>
    </html>
  );
}
