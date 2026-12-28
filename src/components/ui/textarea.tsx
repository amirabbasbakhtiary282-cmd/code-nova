import { cn } from "@/lib/utils";
import { forwardRef, useId, type TextareaHTMLAttributes } from "react";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helper, id, "aria-describedby": ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const inputId = id ?? props.name ?? generatedId;
    const errorId = error ? `${inputId}-error` : undefined;
    const helperId = helper && !error ? `${inputId}-helper` : undefined;
    const describedBy = [ariaDescribedBy, errorId, helperId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex flex-col gap-2">
        {label ? (
          <label htmlFor={inputId} className="text-sm font-semibold text-foreground">
            {label}
          </label>
        ) : null}

        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn("field min-h-28 py-3 leading-7", error ? "border-error focus:border-error" : "", className)}
          {...props}
        />

        {error ? <p id={errorId} role="alert" className="text-xs text-error">{error}</p> : null}
        {!error && helper ? <p id={helperId} className="text-xs leading-relaxed text-muted-foreground">{helper}</p> : null}
      </div>
    );
  },
);

Textarea.displayName = "Textarea";
