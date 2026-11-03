'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api';
import { Alert, EmptyState, PageHeader, Spinner } from '@/components/ui';

export default function CardReadersPage() {
  const [readers, setReaders] = useState<any[]>([]);
  const [cards, setCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [readerForm, setReaderForm] = useState({ name: '', bankName: '', serialNo: '' });
  const [cardForm, setCardForm] = useState({ title: '', maskedPan: '', bankName: '' });
  const [showReader, setShowReader] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, c] = await Promise.all([api<any[]>('/card-readers'), api<any[]>('/bank-cards')]);
      setReaders(Array.isArray(r) ? r : (r as any).items ?? []);
      setCards(Array.isArray(c) ? c : (c as any).items ?? []);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const saveReader = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/card-readers', {
        method: 'POST',
        body: JSON.stringify({
          name: readerForm.name,
          bankName: readerForm.bankName || undefined,
          serialNo: readerForm.serialNo || undefined,
        }),
      });
      setShowReader(false);
      setReaderForm({ name: '', bankName: '', serialNo: '' });
      load();
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت');
    } finally {
      setSaving(false);
    }
  };

  const saveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/bank-cards', {
        method: 'POST',
        body: JSON.stringify({
          title: cardForm.title,
          maskedPan: cardForm.maskedPan || undefined,
          bankName: cardForm.bankName || undefined,
        }),
      });
      setShowCard(false);
      setCardForm({ title: '', maskedPan: '', bankName: '' });
      load();
    } catch (e2) {
      setError(e2 instanceof ApiRequestError ? e2.message : 'خطا در ثبت');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (kind: 'card-readers' | 'bank-cards', id: string, isActive: boolean) => {
    try {
      await api(`/${kind}/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
      load();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : 'خطا در تغییر وضعیت');
    }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner className="h-8 w-8 text-brand-600" /></div>;

  return (
    <div>
      <PageHeader title="کارتخوان‌ها و کارت‌های بانکی" subtitle="دستگاه‌ها و حساب‌های مقصد پرداخت" />
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* کارتخوان‌ها */}
        <div className="card">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">💳 کارتخوان‌ها</h2>
            <button onClick={() => setShowReader(!showReader)} className="btn-primary text-xs">+ افزودن</button>
          </div>

          {showReader && (
            <form onSubmit={saveReader} className="mb-4 space-y-3 rounded-lg bg-gray-50 p-4">
              <input className="input" placeholder="نام دستگاه (مثلاً: کارتخوان اصلی) *" value={readerForm.name} onChange={(e) => setReaderForm({ ...readerForm, name: e.target.value })} required />
              <div className="grid grid-cols-2 gap-2">
                <input className="input" placeholder="بانک" value={readerForm.bankName} onChange={(e) => setReaderForm({ ...readerForm, bankName: e.target.value })} />
                <input className="input" dir="ltr" placeholder="سریال" value={readerForm.serialNo} onChange={(e) => setReaderForm({ ...readerForm, serialNo: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={saving} className="btn-primary text-xs">{saving && <Spinner className="text-white" />} ذخیره</button>
                <button type="button" onClick={() => setShowReader(false)} className="btn-secondary text-xs">انصراف</button>
              </div>
            </form>
          )}

          {readers.length === 0 ? <EmptyState message="کارتخوانی ثبت نشده" /> : (
            <div className="space-y-2">
              {readers.map((r: any) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">{r.name}</div>
                    <div className="text-xs text-gray-400">{r.bank_name ?? '—'} {r.serial_no ? `— ${r.serial_no}` : ''}</div>
                  </div>
                  <button
                    onClick={() => toggle('card-readers', r.id, !r.is_active)}
                    className={`badge cursor-pointer ${r.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}
                  >
                    {r.is_active ? 'فعال' : 'غیرفعال'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* کارت‌های بانکی */}
        <div className="card">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">🏦 کارت‌های بانکی (مقصد کارت‌به‌کارت)</h2>
            <button onClick={() => setShowCard(!showCard)} className="btn-primary text-xs">+ افزودن</button>
          </div>

          {showCard && (
            <form onSubmit={saveCard} className="mb-4 space-y-3 rounded-lg bg-gray-50 p-4">
              <input className="input" placeholder="عنوان (مثلاً: حساب ملت اصلی) *" value={cardForm.title} onChange={(e) => setCardForm({ ...cardForm, title: e.target.value })} required />
              <div className="grid grid-cols-2 gap-2">
                <input className="input" dir="ltr" placeholder="۴ رقم آخر کارت" maxLength={4} value={cardForm.maskedPan} onChange={(e) => setCardForm({ ...cardForm, maskedPan: e.target.value })} />
                <input className="input" placeholder="بانک" value={cardForm.bankName} onChange={(e) => setCardForm({ ...cardForm, bankName: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={saving} className="btn-primary text-xs">{saving && <Spinner className="text-white" />} ذخیره</button>
                <button type="button" onClick={() => setShowCard(false)} className="btn-secondary text-xs">انصراف</button>
              </div>
            </form>
          )}

          {cards.length === 0 ? <EmptyState message="کارتی ثبت نشده" /> : (
            <div className="space-y-2">
              {cards.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border border-gray-100 px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">{c.title}</div>
                    <div className="text-xs text-gray-400" dir="ltr">{c.bank_name ?? ''} {c.masked_pan ? `****${c.masked_pan}` : ''}</div>
                  </div>
                  <button
                    onClick={() => toggle('bank-cards', c.id, !c.is_active)}
                    className={`badge cursor-pointer ${c.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}
                  >
                    {c.is_active ? 'فعال' : 'غیرفعال'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
