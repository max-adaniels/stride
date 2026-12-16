import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "press relative inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-control px-4 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "sheen bg-primary text-on-primary hover:bg-primary-hover",
        secondary: "border-card bg-surface text-ink hover:bg-surface-2",
        ghost: "text-ink hover:bg-surface-2",
        destructive: "bg-problem text-bg hover:opacity-90",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner in place of the label, keeping the button's width and accessible name. */
  pending?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, asChild = false, pending, disabled, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant }), className);
    if (asChild) {
      return (
        <Slot ref={ref} className={classes} {...props}>
          {children}
        </Slot>
      );
    }
    return (
      <button
        ref={ref}
        className={classes}
        disabled={disabled || pending}
        aria-busy={pending || undefined}
        data-pending={pending || undefined}
        {...props}
      >
        <span className="btn-label inline-flex items-center gap-2">{children}</span>
        {pending && (
          <span
            data-spinner
            aria-hidden
            className="btn-spinner absolute inset-0 grid place-items-center"
          >
            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          </span>
        )}
      </button>
    );
  },
);
Button.displayName = "Button";
