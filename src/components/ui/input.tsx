import { cn } from "@/lib/utils";
import { forwardRef, useId, type InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helper, id, "aria-describedby": ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const inputId = id ?? props.name ?? generatedId;
    const errorId = error ? `${inputId}-error` : undefined;
    const helperId = helper && !error ? `${inputId}-helper` : undefined;
    const describedBy = [ariaDescribedBy, errorId, helperId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex flex-col gap-1.5">
        {label ? (
          <label htmlFor={inputId} className="text-sm font-medium text-foreground">
            {label}
          </label>
        ) : null}

        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-10 rounded-xl border border-border bg-surface px-3 text-sm text-foreground",
            "placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring",
            error ? "border-error focus:ring-error" : "",
            className,
          )}
          {...props}
        />

        {error ? (
          <p id={errorId} role="alert" className="text-xs text-error">
            {error}
          </p>
        ) : null}
        {!error && helper ? (
          <p id={helperId} className="text-xs text-muted-foreground">
            {helper}
          </p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = "Input";
