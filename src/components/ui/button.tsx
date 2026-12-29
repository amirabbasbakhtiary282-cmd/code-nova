"use client";

import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "onAnimationEnd"
>;

export interface ButtonProps extends NativeButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variants: Record<ButtonVariant, string> = {
  primary: "border border-primary bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(var(--primary-hover)))] text-primary-foreground shadow-[0_10px_28px_-14px_hsl(var(--primary)),inset_0_1px_0_rgba(255,255,255,0.22)] hover:border-primary-hover hover:bg-primary-hover",
  secondary: "border border-border bg-[linear-gradient(180deg,hsl(var(--surface-elevated)),hsl(var(--surface)))] text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-primary/40 hover:bg-surface",
  ghost: "border border-transparent bg-transparent text-muted-foreground hover:bg-surface-elevated hover:text-foreground",
  outline: "border border-border bg-surface/85 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-primary/50 hover:bg-primary/5 hover:text-primary",
  danger: "border border-error bg-[linear-gradient(135deg,hsl(var(--error)),hsl(var(--error)/0.85))] text-[hsl(var(--background))] hover:opacity-90",
};

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 text-sm",
  md: "min-h-11 px-5 text-sm",
  lg: "min-h-12 px-7 text-base",
  icon: "h-11 w-11 shrink-0 p-0 text-sm",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-full font-semibold no-underline transition-all duration-150",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        disabled={disabled || loading}
        whileTap={{ scale: 0.99 }}
        className={cn(buttonClass(variant, size), className)}
        {...props}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {children}
      </motion.button>
    );
  },
);

Button.displayName = "Button";
