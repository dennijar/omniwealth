// ============================================================
// OmniWealth – shared UI primitives (Apple-inspired dark system)
// Neutral surfaces, hairline borders, one accent colour, SF-style
// typography and iOS-like controls. Reused across every screen.
// ============================================================

import React, { useEffect } from 'react';
import { Loader2, X } from 'lucide-react';
import { cn } from '../utils/cn';

// ── Page header ───────────────────────────────────────────────
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-4 px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-5">
      <div className="min-w-0">
        <h1 className="text-[32px] sm:text-[34px] leading-[1.08] font-bold tracking-[-0.03em] text-ink">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-[15px] text-muted leading-snug">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </header>
  );
}

// ── Surfaces ──────────────────────────────────────────────────
export function Card({
  className,
  children,
  ...rest
}: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      className={cn('rounded-[22px] bg-surface border border-hairline', className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={cn('px-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-faint', className)}>
      {children}
    </h2>
  );
}

// ── Buttons ───────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white hover:bg-[#0077ed] active:bg-[#0068d1]',
  secondary: 'bg-surface-2 text-ink hover:bg-surface-3 active:bg-[#48484a] border border-hairline',
  ghost: 'bg-transparent text-accent hover:bg-accent-soft active:bg-accent-soft',
  destructive: 'bg-negative/90 text-white hover:bg-negative active:bg-[#e03a30]',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-[13px] gap-1.5',
  md: 'h-10 px-4 text-[15px] gap-2',
  lg: 'h-12 px-5 text-[16px] gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: React.ComponentPropsWithoutRef<'button'> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap',
        'transition-[background-color,transform,opacity] duration-150 active:scale-[0.98]',
        'disabled:opacity-40 disabled:pointer-events-none',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({
  className,
  children,
  ...rest
}: React.ComponentPropsWithoutRef<'button'>) {
  return (
    <button
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center rounded-full text-muted',
        'bg-surface-2 hover:bg-surface-3 hover:text-ink transition-colors active:scale-95 disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

// ── Segmented control ─────────────────────────────────────────
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
}: {
  options: ReadonlyArray<{ value: T; label: React.ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="tablist"
      className={cn('inline-flex max-w-full overflow-x-auto no-scrollbar rounded-[12px] bg-surface-2 p-[3px]', className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'rounded-[9px] font-semibold whitespace-nowrap transition-all',
              size === 'sm' ? 'px-3 py-1 text-[12px]' : 'px-3.5 py-1.5 text-[13px]',
              active ? 'bg-[#636366] text-white shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Switch (iOS style) ────────────────────────────────────────
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-[31px] w-[51px] flex-shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40',
        checked ? 'bg-positive' : 'bg-surface-3',
      )}
    >
      <span
        className={cn(
          'absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.35)] transition-transform duration-200',
          checked ? 'translate-x-[20px]' : 'translate-x-0',
        )}
      />
    </button>
  );
}

// ── Form field helpers ────────────────────────────────────────
export const inputClass =
  'w-full rounded-[12px] bg-surface-2 border border-transparent px-4 py-3 text-[15px] text-ink ' +
  'placeholder:text-faint focus:border-accent/70 focus:outline-none transition-colors';

export const labelClass = 'block text-[13px] font-medium text-muted mb-1.5';

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className={labelClass}>
        {label}
        {hint && <span className="ml-1.5 font-normal text-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

// ── Badge ─────────────────────────────────────────────────────
type BadgeTone = 'neutral' | 'positive' | 'negative' | 'warning' | 'accent';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-muted',
  positive: 'bg-positive/15 text-positive',
  negative: 'bg-negative/15 text-negative',
  warning: 'bg-warning/15 text-warning',
  accent: 'bg-accent-soft text-accent',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular', BADGE_TONES[tone], className)}>
      {children}
    </span>
  );
}

// ── Sheet / modal ─────────────────────────────────────────────
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const maxW = size === 'sm' ? 'sm:max-w-sm' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Tutup"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-md animate-fade-in cursor-default"
      />
      <div
        className={cn(
          'relative w-full bg-surface border border-hairline shadow-[0_24px_80px_rgba(0,0,0,0.6)]',
          'rounded-t-[26px] sm:rounded-[26px] animate-sheet-up sm:animate-rise flex flex-col max-h-[92vh] sm:max-h-[86vh]',
          maxW,
        )}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-9 rounded-full bg-surface-3" />
        </div>
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-3 sm:pt-5 pb-3">
          <div className="min-w-0">
            <h2 className="text-[19px] font-bold tracking-[-0.01em] text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
          <IconButton onClick={onClose} aria-label="Tutup">
            <X size={16} />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-5 sm:px-6 pb-5 flex-1">
          {children}
        </div>
        {footer && (
          <div
            className="border-t border-hairline px-5 sm:px-6 py-4"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 16px)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────
export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-12">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">
        {icon}
      </div>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {message && <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ── Spinner / skeleton ────────────────────────────────────────
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('animate-spin', className)} size={16} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[12px] bg-surface-2', className)} />;
}
