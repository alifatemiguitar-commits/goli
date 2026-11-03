'use client';

import { useEffect, useState } from 'react';

declare global {
  interface Window {
    deferredInstallPrompt?: Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
  }
}

export default function PwaRegister() {
  const [installable, setInstallable] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      window.deferredInstallPrompt = event as Window['deferredInstallPrompt'];
      setInstallable(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const install = async () => {
    if (window.deferredInstallPrompt) {
      await window.deferredInstallPrompt.prompt();
      setInstallable(false);
      window.deferredInstallPrompt = undefined;
    } else {
      setShowIosHint(true);
    }
  };

  return (
    <>
      {installable && (
        <button onClick={install} className="fixed bottom-4 right-4 z-50 rounded-full bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-lg">
          نصب گل‌یار روی گوشی
        </button>
      )}
      {showIosHint && (
        <div className="fixed inset-x-4 bottom-4 z-50 rounded-2xl border border-brand-100 bg-white p-4 text-sm shadow-xl">
          <button className="float-left text-gray-400" onClick={() => setShowIosHint(false)}>×</button>
          برای نصب روی آیفون، در Safari روی دکمه Share بزنید و گزینهٔ <b>Add to Home Screen</b> را انتخاب کنید.
        </div>
      )}
    </>
  );
}
