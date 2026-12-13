import React from 'react';
import { cn } from '@/lib/utils';
import { X, CheckCircle2, AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { useEpoStore } from '@/store/useEpoStore';
import { PostureState, FallSeverity, FallStatus } from '@/types/epo';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'emerald' | 'outline' | 'ghost' | 'coral' | 'secondary' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'emerald', size = 'md', children, ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      emerald:
        'bg-[#0E7C55] hover:bg-[#0B6444] text-white shadow-xs border border-[#0B6444]/20 active:scale-[0.99]',
      outline:
        'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs active:scale-[0.99]',
      ghost: 'bg-transparent hover:bg-slate-100 text-slate-700',
      coral:
        'bg-[#E5484D] hover:bg-[#CE2C31] text-white shadow-xs border border-[#CE2C31]/20 active:scale-[0.99]',
      secondary:
        'bg-emerald-50 hover:bg-emerald-100/80 text-[#0E7C55] border border-emerald-200/70',
      dark: 'bg-[#06281E] hover:bg-[#0B3B2D] text-white shadow-xs',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs font-medium rounded-lg gap-1.5',
      md: 'h-10 px-4 text-sm font-medium rounded-xl gap-2',
      lg: 'h-11 px-5 text-sm font-semibold rounded-xl gap-2.5',
      icon: 'h-9 w-9 rounded-xl justify-center',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:pointer-events-none select-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03),0_4px_12px_rgba(15,23,42,0.02)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PostureBadge({ posture, size = 'md' }: { posture: PostureState | null; size?: 'sm' | 'md' }) {
  const styles: Record<PostureState, { bg: string; text: string; dot: string }> = {
    Walking: {
      bg: 'bg-emerald-50 border-emerald-200/80',
      text: 'text-emerald-700',
      dot: 'bg-emerald-500',
    },
    Sitting: {
      bg: 'bg-blue-50 border-blue-200/80',
      text: 'text-blue-700',
      dot: 'bg-blue-500',
    },
    Standing: {
      bg: 'bg-amber-50 border-amber-200/80',
      text: 'text-amber-700',
      dot: 'bg-amber-500',
    },
    Lying: {
      bg: 'bg-purple-50 border-purple-200/80',
      text: 'text-purple-700',
      dot: 'bg-purple-500',
    },
    Inactivity: {
      bg: 'bg-slate-100 border-slate-300',
      text: 'text-slate-700',
      dot: 'bg-slate-500',
    },
  };
  const st = posture ? styles[posture] : styles.Inactivity;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium rounded-full border',
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs',
        st.bg,
        st.text
      )}
    >
      <span className={cn('w-2 h-2 rounded-full', st.dot)} />
      {posture ?? '—'}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: null | FallSeverity | 'Normal' | 'Critical' }) {
  if (severity === 'High' || severity === 'Critical') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFEFEF] text-[#D9383A] border border-red-200/70">
        {severity ?? '—'}
      </span>
    );
  }
  if (severity === 'Medium') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/70">
        Medium
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
      {severity ?? '—'}
    </span>
  );
}

export function FallStatusBadge({ status }: { status: FallStatus }) {
  switch (status) {
    case 'Acknowledged':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
          Acknowledged
        </span>
      );
    case 'Resolved':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
          Resolved
        </span>
      );
    case 'Fall detected':
    case 'False Alarm':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
          {status}
        </span>
      );
    case 'Active Emergency':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FFEFEF] text-[#D9383A] border border-red-200 animate-pulse">
          <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
          Active Emergency
        </span>
      );
  }
}

export function SignalBars({ strength }: { strength: number }) {
  const activeBars = strength >= 90 ? 4 : strength >= 70 ? 3 : strength >= 40 ? 2 : strength > 0 ? 1 : 0;
  return (
    <div className="inline-flex items-center gap-2" title={`Radar Signal: ${strength}%`}>
      <span className="text-xs font-semibold text-slate-700">{strength}%</span>
      <div className="flex items-end gap-0.5 h-3.5">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            style={{ height: `${bar * 3 + 2}px` }}
            className={cn(
              'w-1 rounded-xs transition-colors',
              bar <= activeBars ? 'bg-[#0E7C55]' : 'bg-slate-200'
            )}
          />
        ))}
      </div>
    </div>
  );
}

export function MiniSparkline({ data, color = '#0E7C55' }: { data: number[]; color?: string }) {
  const max = Math.max(...data, 100);
  const min = Math.min(...data, 0);
  const range = Math.max(max - min, 1);
  const width = 120;
  const height = 36;
  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((val - min) / range) * (height - 8) - 4;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${height} ${points} ${width},${height}`}
        fill="url(#sparkGrad)"
      />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className={cn(
          'bg-white rounded-2xl border border-slate-200 shadow-2xl w-full overflow-hidden',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-xl h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useEpoStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.variant === 'danger' ? (
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
          ) : t.variant === 'warning' ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          ) : t.variant === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-[#0E7C55] shrink-0" />
          ) : (
            <Info className="w-5 h-5 text-blue-600 shrink-0" />
          );

        return (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 p-4 rounded-xl bg-white border shadow-lg transition-all',
              t.variant === 'danger'
                ? 'border-red-200 bg-red-50/40'
                : t.variant === 'warning'
                ? 'border-amber-200'
                : 'border-slate-200'
            )}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">{t.title}</p>
              {t.description && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
