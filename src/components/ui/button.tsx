import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'default', size = 'default', ...props }, ref) => {
    let baseStyles = 'inline-flex items-center justify-center rounded-lg font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]';
    
    let variantStyles = '';
    switch (variant) {
      case 'default':
        variantStyles = 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 shadow-indigo-600/10';
        break;
      case 'destructive':
        variantStyles = 'bg-rose-600 text-white shadow-sm hover:bg-rose-500 shadow-rose-600/10';
        break;
      case 'outline':
        variantStyles = 'border border-zinc-800 bg-transparent text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100';
        break;
      case 'secondary':
        variantStyles = 'bg-zinc-800 text-zinc-100 shadow-sm hover:bg-zinc-700';
        break;
      case 'ghost':
        variantStyles = 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200';
        break;
      case 'link':
        variantStyles = 'text-indigo-400 underline-offset-4 hover:underline hover:text-indigo-300';
        break;
    }

    let sizeStyles = '';
    switch (size) {
      case 'default':
        sizeStyles = 'h-9 px-4 py-2 text-sm';
        break;
      case 'sm':
        sizeStyles = 'h-8 px-3 text-xs';
        break;
      case 'lg':
        sizeStyles = 'h-10 px-8 text-base';
        break;
      case 'icon':
        sizeStyles = 'h-9 w-9';
        break;
    }

    return (
      <button
        ref={ref}
        className={`${baseStyles} ${variantStyles} ${sizeStyles} ${className}`}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
