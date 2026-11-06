import type { ReactNode } from "react";

type FormFieldProps = {
  label: string;
  htmlFor: string;
  children: ReactNode;
  helperText?: string;
  error?: string;
  required?: boolean;
  className?: string;
};

export default function FormField({
  label,
  htmlFor,
  children,
  helperText,
  error,
  required = false,
  className = "",
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label className="block text-sm font-semibold text-ink" htmlFor={htmlFor}>
        {label}
        {required && (
          <>
            <span className="ml-1 text-danger" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </>
        )}
      </label>

      {children}

      {error ? (
        <p id={`${htmlFor}-error`} className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : (
        helperText && (
          <p id={`${htmlFor}-help`} className="text-xs leading-5 text-muted">
            {helperText}
          </p>
        )
      )}
    </div>
  );
}
