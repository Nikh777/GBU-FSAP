import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, className = '', id, ...props }, ref) => {
    const inputId = id || props.name;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-xs font-semibold text-[#1A1A1A] mb-1.5 uppercase tracking-wider">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`w-full px-3 py-2 text-sm bg-white border rounded-xs transition-colors focus-ring placeholder-[#A8A29E] text-[#1A1A1A] ${
            error
              ? 'border-rose-500 focus:ring-rose-500'
              : 'border-[#E5E5E5] hover:border-[#D6D3D1] focus:border-gbu-maroon'
          } ${className}`}
          {...props}
        />
        {error && <p className="text-xs text-rose-600 mt-1 font-medium">{error}</p>}
        {helperText && !error && <p className="text-xs text-[#737373] mt-1">{helperText}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
