import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  className = '',
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium transition-colors duration-150 rounded-sm focus-ring select-none';

  const sizeStyles = {
    sm: 'px-3 py-1.5 text-xs min-h-[36px]',
    md: 'px-4 py-2 text-sm min-h-[42px]',
    lg: 'px-6 py-2.5 text-base min-h-[48px]',
  };

  const variantStyles = {
    primary:
      'bg-gbu-maroon text-white hover:bg-gbu-maroon-800 active:bg-gbu-maroon-900 border border-gbu-maroon-800 shadow-sm disabled:opacity-50 disabled:pointer-events-none',
    secondary:
      'bg-[#F5F5F4] text-[#1A1A1A] hover:bg-[#E7E5E4] border border-[#E7E5E4] disabled:opacity-50 disabled:pointer-events-none',
    outline:
      'bg-transparent text-gbu-maroon border border-gbu-maroon hover:bg-gbu-maroon-50 disabled:opacity-50 disabled:pointer-events-none',
    danger:
      'bg-rose-700 text-white hover:bg-rose-800 border border-rose-800 disabled:opacity-50 disabled:pointer-events-none',
    ghost:
      'bg-transparent text-[#525252] hover:bg-[#F5F5F4] hover:text-[#1A1A1A] disabled:opacity-50 disabled:pointer-events-none',
  };

  return (
    <motion.button
      whileHover={disabled || isLoading ? undefined : { y: -1 }}
      whileTap={disabled || isLoading ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.12 }}
      disabled={disabled || isLoading}
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <span className="flex items-center gap-2">
          <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          <span>Processing...</span>
        </span>
      ) : (
        children
      )}
    </motion.button>
  );
};
