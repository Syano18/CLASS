import React from 'react';

type BadgeVariant = 'green' | 'amber' | 'slate' | 'red' | 'blue' | 'indigo';

const VARIANT_CLASSES: Record<BadgeVariant, { container: string; dot: string }> = {
  green: {
    container: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  amber: {
    container: 'bg-amber-50 text-amber-700 border-amber-200/80',
    dot: 'bg-amber-500',
  },
  slate: {
    container: 'bg-slate-100 text-slate-600 border-slate-200/80',
    dot: 'bg-slate-400',
  },
  red: {
    container: 'bg-rose-50 text-rose-600 border-rose-200/80',
    dot: 'bg-rose-500',
  },
  blue: {
    container: 'bg-blue-50 text-blue-700 border-blue-200/80',
    dot: 'bg-blue-500',
  },
  indigo: {
    container: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    dot: 'bg-indigo-500',
  },
};

interface StatusBadgeProps {
  label: string;
  variant: BadgeVariant;
  showDot?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  variant,
  showDot = true,
  className = '',
}) => {
  const styles = VARIANT_CLASSES[variant];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap ${styles.container} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />}
      {label}
    </span>
  );
};
