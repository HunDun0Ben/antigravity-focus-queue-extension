import { X } from 'lucide-react';
import { EXTENSION_ICON_DATA_URL } from '../simulator/mockData';
import type { SimulatedToast } from '../simulator/types';

interface OsNotificationToastProps {
  toasts: SimulatedToast[];
  onClickToast: (toast: SimulatedToast) => void;
  onDismissToast: (id: string) => void;
}

export function OsNotificationToast({
  toasts,
  onClickToast,
  onDismissToast
}: OsNotificationToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[70] flex flex-col gap-2 w-[336px] pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="button"
          tabIndex={0}
          onClick={() => onClickToast(toast)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onClickToast(toast);
            }
          }}
          className="pointer-events-auto rounded-xl border p-3 flex items-start gap-3 cursor-pointer shadow-lg transition-transform duration-150 hover:-translate-y-0.5 text-left"
          style={{
            backgroundColor: 'var(--card)',
            borderColor: 'var(--border)',
            color: 'var(--foreground)'
          }}
        >
          <img
            src={EXTENSION_ICON_DATA_URL}
            alt="Antigravity Focus Queue"
            className="w-9 h-9 rounded-lg shrink-0 mt-0.5"
          />

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-medium truncate"
                style={{ color: 'var(--muted-foreground)' }}
              >
                OS Notification · {toast.contextMessage}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissToast(toast.id);
                }}
                className="w-5 h-5 rounded inline-flex items-center justify-center cursor-pointer hover:bg-[var(--muted)] shrink-0"
                style={{ color: 'var(--muted-foreground)' }}
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-[12.5px] font-semibold leading-snug truncate">{toast.title}</div>
            <div
              className="text-[11.5px] leading-snug line-clamp-2"
              style={{ color: 'var(--muted-foreground)' }}
            >
              {toast.message}
            </div>

            <div
              className="pt-1 text-[11px] font-medium"
              style={{ color: toast.kind === 'request' ? 'var(--warning)' : 'var(--success)' }}
            >
              Click to jump to /c/{toast.cascadeId.slice(0, 8)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
