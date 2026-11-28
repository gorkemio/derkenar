import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Düğme. Bir görünümde en fazla bir `primary` (işaret rengi) bulunur; geri kalanlar
 * `secondary`, `ghost` ya da `quiet` olur. Yükseklik sabit değil, `min-height` ile verilir.
 */
export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none',
    'rounded-control font-ui font-medium cursor-pointer',
    'transition-[background-color,color,border-color,box-shadow,opacity] duration-(--dur-1) ease-out',
    'disabled:pointer-events-none disabled:opacity-40',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-mark text-on-mark hover:bg-mark-hover shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_2px_var(--shadow-color-soft)]',
        secondary: 'border border-rule bg-raised text-ink hover:border-rule-strong hover:bg-hover',
        ghost: 'text-ink-2 hover:bg-hover hover:text-ink active:bg-press',
        quiet:
          'px-0! min-h-0! text-ink-2 underline decoration-rule-strong underline-offset-[5px] hover:text-ink hover:decoration-ink-3',
        danger: 'text-danger hover:bg-danger-wash',
      },
      size: {
        sm: 'min-h-7 px-2.5 text-ui',
        md: 'min-h-8 px-3 text-ui',
        lg: 'min-h-10 px-4 text-body',
        icon: 'size-8',
        'icon-sm': 'size-7 rounded-[5px]',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const cls = cn(buttonVariants({ variant, size }), className);
    if (asChild) return <Slot.Root ref={ref} className={cls} {...props} />;
    return <button ref={ref} type={type} className={cls} {...props} />;
  },
);
Button.displayName = 'Button';
