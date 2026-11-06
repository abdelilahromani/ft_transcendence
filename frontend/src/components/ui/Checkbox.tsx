import type { InputHTMLAttributes, ReactNode } from "react";

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
  description?: ReactNode;
  error?: boolean;
};

export default function Checkbox({
  label,
  description,
  error = false,
  className = "",
  disabled,
  "aria-invalid": ariaInvalid,
  ...props
}: CheckboxProps) {
  return (
    <label
      className={`flex w-fit items-start gap-3 text-sm ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      }`}
    >
      <input
        {...props}
        type="checkbox"
        disabled={disabled}
        aria-invalid={error ? true : ariaInvalid}
        className={`mt-0.5 h-4 w-4 shrink-0 rounded border-border-strong accent-brand ${className}`}
      />

      <span>
        <span className="block font-medium text-ink">{label}</span>
        {description && (
          <span className="mt-0.5 block leading-5 text-muted">{description}</span>
        )}
      </span>
    </label>
  );
}
