import { cn } from '../lib/utils';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export default function BrandLogo({ variant = 'dark', size = 'md', className }: BrandLogoProps) {
  const iconBoxSize = size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-xl';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0', className)}>
      <div
        className={cn(
          iconBoxSize,
          'relative flex items-center justify-center overflow-hidden shadow-sm',
          variant === 'light'
            ? 'bg-gradient-to-br from-[#6D28D9] to-[#14B8A6] text-white'
            : 'bg-gradient-to-br from-[#0B1026] via-[#3B1D7A] to-[#0D9488] text-white'
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-5 h-5"
          aria-hidden="true"
        >
          <path
            d="M4 17.5L10.2 11.3L14 14.8L20 7.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 7.5H20V12"
            stroke="#5EEAD4"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="4" cy="17.5" r="1.6" fill="#C4B5FD" />
        </svg>
      </div>
      <span
        className={cn(
          'font-display font-bold tracking-tight',
          textSize,
          variant === 'light' ? 'text-white' : 'text-[#0B1026]'
        )}
      >
        Prime
        <span className={variant === 'light' ? 'text-[#5EEAD4]' : 'text-[#6D28D9]'}>
          Profit
        </span>
      </span>
    </div>
  );
}
