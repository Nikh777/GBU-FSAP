import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'available' | 'allocated' | 'locked' | 'pending' | 'info' | 'neutral';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  className = '',
}) => {
  const variantStyles = {
    available: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    allocated: 'bg-stone-100 text-stone-700 border-stone-300',
    locked: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    info: 'bg-blue-50 text-blue-800 border-blue-200',
    neutral: 'bg-gray-50 text-gray-700 border-gray-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-xs border select-none ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
