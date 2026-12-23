import { ReactNode } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';

interface ProtectedRouteProps {
  authReady: boolean;
  isAuthenticated: boolean;
  fallback: ReactNode;
  children: ReactNode;
}

export function ProtectedRoute({
  authReady,
  isAuthenticated,
  fallback,
  children,
}: ProtectedRouteProps) {
  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-6 text-center text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl bg-[#0F172A] shadow-xl ring-4 ring-[#A7F432]/30">
          <img
            src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
            alt="Arifwala PK"
            className="h-full w-full scale-110 object-cover"
          />
        </div>
        <div className="mt-5 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Loader2 className="h-4 w-4 animate-spin text-[#01411C] dark:text-[#A7F432]" />
          <span>Verifying secure session…</span>
        </div>
        <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500 dark:text-neutral-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Protected route · Arifwala PK
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
