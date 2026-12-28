import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, updateDoc, arrayUnion } from 'firebase/firestore';
import { AlertTriangle, Inbox, Mail, MailOpen, ChevronLeft } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import type { DriverRegistrationData } from '../types/ride';

interface InboxMessage {
  id: string;
  source: string;
  title?: string;
  subject?: string;
  body?: string;
  message?: string;
  text?: string;
  type?: string;
  category?: string;
  severity?: string;
  sender?: string;
  from?: string;
  read?: boolean;
  readBy?: string[];
  createdAt?: any;
  timestamp?: any;
  [key: string]: any;
}

function timeOf(m: InboxMessage): number {
  const v = m.createdAt ?? m.timestamp ?? m.sentAt ?? 0;
  if (typeof v === 'number') return v;
  if (v && typeof v.toMillis === 'function') return v.toMillis();
  if (v && typeof v.seconds === 'number') return v.seconds * 1000;
  const parsed = Date.parse(String(v));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isWarning(m: InboxMessage): boolean {
  return /warn|alert|penalty|violation|suspend/i.test(`${m.type || ''} ${m.category || ''} ${m.severity || ''} ${m.title || ''}`);
}

function useDriverMessages(driverProfile: DriverRegistrationData | null) {
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const ids = useMemo(() => {
    const user = auth.currentUser;
    return [user?.uid, user?.email, driverProfile?.phone, driverProfile?.fullName].filter(Boolean).map((v) => String(v).toLowerCase());
  }, [driverProfile?.phone, driverProfile?.fullName]);
  useEffect(() => {
    const bySource: Record<string, InboxMessage[]> = {};
    const publish = () => {
      const all = Object.values(bySource).flat().filter((m) => {
        const target = String(m.driverId || m.recipientId || m.to || m.phone || m.driverPhone || m.audience || '').toLowerCase();
        if (!target || ['all', 'broadcast', 'drivers', 'driver', 'everyone'].includes(target)) return true;
        return ids.includes(target);
      });
      all.sort((a, b) => timeOf(b) - timeOf(a));
      setMessages(all);
      setLoading(false);
    };
    const unsubs = ['driverMessages', 'inbox'].map((name) => onSnapshot(collection(db, name), (snap) => {
      bySource[name] = snap.docs.map((d) => ({ id: d.id, source: name, ...(d.data() as any) }));
      publish();
    }, () => { bySource[name] = bySource[name] || []; setError('Messages load nahi ho sake. Internet check karein.'); publish(); }));
    return () => unsubs.forEach((u) => u());
  }, [ids.join('|')]);
  const me = ids[0] || '';
  const isRead = (m: InboxMessage) => Boolean(m.read) || Boolean(me && Array.isArray(m.readBy) && m.readBy.map(String).includes(me));
  const unread = messages.filter((m) => !isRead(m)).length;
  const markRead = async (m: InboxMessage) => {
    setMessages((prev) => prev.map((x) => x.id === m.id && x.source === m.source ? { ...x, read: true } : x));
    try { await updateDoc(doc(db, m.source, m.id), { read: true, readAt: Date.now(), ...(me ? { readBy: arrayUnion(me) } : {}) }); } catch { /* local read state already shown */ }
  };
  return { messages, loading, error, unread, isRead, markRead };
}

export function useDriverInboxCount(driverProfile: DriverRegistrationData | null) {
  return useDriverMessages(driverProfile).unread;
}

export default function DriverInboxPanel({ driverProfile, onBack }: { driverProfile: DriverRegistrationData | null; onBack?: () => void }) {
  const { messages, loading, error, unread, isRead, markRead } = useDriverMessages(driverProfile);
  const [openId, setOpenId] = useState('');
  return (
    <div className="min-h-full overflow-y-auto bg-emerald-50/60 px-4 pb-48 pt-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Back" onClick={onBack} className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm border border-emerald-100"><ChevronLeft className="h-5 w-5 text-slate-800" /></button>
        <div className="flex items-center gap-2 text-base font-black text-slate-900"><Inbox className="h-5 w-5 text-emerald-600" />Inbox{unread > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-black text-white">{unread}</span>}</div>
        <div className="w-11" />
      </div>
      <p className="mt-3 text-center text-xs font-semibold text-slate-500">Company / Admin ke messages aur warnings yahan aayenge.</p>
      {error && <div className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm font-semibold text-amber-800">{error}</div>}
      <div className="mt-4 space-y-3">
        {loading ? <div className="rounded-3xl bg-white p-6 text-center text-sm font-bold text-slate-500 shadow-sm">Messages load ho rahe hain…</div>
        : messages.length === 0 ? (
          <div className="rounded-3xl bg-white p-8 text-center shadow-sm border border-emerald-100">
            <Inbox className="mx-auto h-10 w-10 text-emerald-600" />
            <div className="mt-3 text-base font-black text-slate-900">Abhi koi message nahi</div>
            <p className="mt-1 text-sm font-semibold text-slate-500">Admin ki taraf se message aane par yahan nazar aayega.</p>
          </div>
        ) : messages.map((m) => {
          const warn = isWarning(m);
          const read = isRead(m);
          const key = `${m.source}:${m.id}`;
          const open = openId === key;
          const when = timeOf(m);
          return (
            <button key={key} type="button" onClick={() => { setOpenId(open ? '' : key); if (!read) void markRead(m); }} className={`w-full rounded-3xl border p-4 text-left shadow-sm ${warn ? 'bg-red-50 border-red-300' : 'bg-white border-emerald-100'} ${read ? 'opacity-80' : ''}`}>
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${warn ? 'bg-red-600 text-white' : 'bg-emerald-100 text-emerald-700'}`}>{warn ? <AlertTriangle className="h-5 w-5" /> : read ? <MailOpen className="h-5 w-5" /> : <Mail className="h-5 w-5" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`truncate text-sm ${read ? 'font-bold text-slate-700' : 'font-black text-slate-900'}`}>{m.title || m.subject || (warn ? 'Warning' : 'Company message')}</span>
                    {warn && <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">Warning</span>}
                    {!read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" aria-label="Unread" />}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-500">{m.sender || m.from || 'Arifwala PK Admin'}{when ? ` · ${new Date(when).toLocaleString('en-PK')}` : ''} · {read ? 'Parha hua' : 'Na-parha'}</div>
                  <p className={`mt-2 text-sm leading-relaxed ${warn ? 'text-red-900' : 'text-slate-700'} ${open ? '' : 'line-clamp-2'}`}>{m.body || m.message || m.text || ''}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
