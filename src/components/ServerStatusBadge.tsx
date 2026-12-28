import { useEffect, useState } from 'react';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { ServerConnectionStatus } from '../types/ride';
import { db } from '../lib/firebase';

const STATUS_DOC_PATH = ['appConfig', 'serverStatus'] as const;

function getErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '').toLowerCase();
  }
  return '';
}

function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  const code = getErrorCode(err);
  // Any structured server rejection means Firestore responded online.
  if (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code === 'not-found' ||
    code === 'failed-precondition' ||
    code === 'invalid-argument'
  ) {
    return false;
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (
    msg.includes('permission') ||
    msg.includes('missing or insufficient') ||
    msg.includes('not found')
  ) {
    return false;
  }
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

// Single shared Firestore status listener across all mounted badges
let sharedStatus: ServerConnectionStatus =
  typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting';
const listeners = new Set<(status: ServerConnectionStatus) => void>();
let unsubscribeShared: (() => void) | null = null;
let windowListenersAttached = false;
let probeInFlight = false;
let lastWarnKey = '';

function notifyListeners(next: ServerConnectionStatus) {
  if (sharedStatus === next) return;
  sharedStatus = next;
  listeners.forEach((cb) => cb(next));
}

function warnOnce(key: string, err: unknown) {
  if (lastWarnKey === key) return;
  lastWarnKey = key;
  console.warn(`Firestore status listener notice (${key}):`, err);
}

function probeServerReachability() {
  if (probeInFlight) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    notifyListeners('offline');
    return;
  }
  probeInFlight = true;
  getDocFromServer(doc(db, STATUS_DOC_PATH[0], STATUS_DOC_PATH[1]))
    .then(() => {
      notifyListeners('connected');
    })
    .catch((err: unknown) => {
      if (isNetworkOfflineError(err)) {
        notifyListeners('offline');
      } else {
        // permission-denied / not-found confirms Firestore server responded online
        notifyListeners('connected');
      }
    })
    .finally(() => {
      probeInFlight = false;
    });
}

function handleBrowserOnline() {
  if (sharedStatus === 'offline') {
    notifyListeners('connecting');
  }
  probeServerReachability();
}

function handleBrowserOffline() {
  notifyListeners('offline');
}

function startSharedListener() {
  if (!windowListenersAttached && typeof window !== 'undefined') {
    windowListenersAttached = true;
    window.addEventListener('online', handleBrowserOnline);
    window.addEventListener('offline', handleBrowserOffline);
  }
  if (unsubscribeShared) return;

  unsubscribeShared = onSnapshot(
    doc(db, STATUS_DOC_PATH[0], STATUS_DOC_PATH[1]),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        notifyListeners('offline');
        return;
      }
      if (!snapshot.metadata.fromCache) {
        lastWarnKey = '';
        notifyListeners('connected');
        return;
      }
      // Cached snapshot received first — verify live server reachability once
      probeServerReachability();
    },
    (err) => {
      const code = getErrorCode(err) || 'error';
      if (isNetworkOfflineError(err)) {
        warnOnce(`offline:${code}`, err);
        notifyListeners('offline');
      } else {
        // Handle permission-denied / missing-doc cleanly: server IS online
        warnOnce(`reachable:${code}`, err);
        notifyListeners('connected');
      }
    }
  );
}

function stopSharedListenerIfIdle() {
  if (listeners.size > 0) return;
  if (unsubscribeShared) {
    unsubscribeShared();
    unsubscribeShared = null;
  }
  if (windowListenersAttached && typeof window !== 'undefined') {
    windowListenersAttached = false;
    window.removeEventListener('online', handleBrowserOnline);
    window.removeEventListener('offline', handleBrowserOffline);
  }
}

export function useServerStatus(): ServerConnectionStatus {
  const [status, setStatus] = useState<ServerConnectionStatus>(sharedStatus);

  useEffect(() => {
    listeners.add(setStatus);
    setStatus(sharedStatus);
    startSharedListener();

    return () => {
      listeners.delete(setStatus);
      stopSharedListenerIfIdle();
    };
  }, []);

  return status;
}

interface ServerStatusBadgeProps {
  status?: ServerConnectionStatus;
  compact?: boolean;
  darkSurface?: boolean;
}

export function ServerStatusBadge({
  status: externalStatus,
  compact = false,
  darkSurface = false,
}: ServerStatusBadgeProps) {
  const internalStatus = useServerStatus();
  const status = externalStatus ?? internalStatus;

  const label =
    status === 'connected'
      ? 'Server Connected • Live'
      : status === 'connecting'
      ? 'Connecting to Server...'
      : 'Server Offline';

  const dotClass =
    status === 'connected'
      ? 'bg-emerald-500'
      : status === 'connecting'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-rose-500';

  const containerClass = darkSurface
    ? status === 'connected'
      ? 'border-emerald-500/35 bg-[#161816]/90 text-emerald-300'
      : status === 'connecting'
      ? 'border-amber-500/35 bg-[#161816]/90 text-amber-300'
      : 'border-rose-500/40 bg-[#161816]/90 text-rose-300'
    : status === 'connected'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
    : status === 'connecting'
    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
    : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300';

  return (
    <div
      role="status"
      aria-live="polite"
      title={`Firestore Live Telemetry: ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold shadow-sm backdrop-blur-md transition-colors whitespace-nowrap shrink-0 ${
        compact ? 'text-[10px]' : 'text-[11px]'
      } ${containerClass}`}
    >
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
      <span>{label}</span>
    </div>
  );
}
