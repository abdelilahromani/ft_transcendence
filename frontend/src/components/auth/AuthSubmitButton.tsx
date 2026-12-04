
import type { ButtonHTMLAttributes } from "react";

type AuthSubmitButtonProps =
  ButtonHTMLAttributes<HTMLButtonElement> & {
    loading: boolean;
    loadingLabel: string;
  };

export default function AuthSubmitButton({
  loading,
  loadingLabel,
  disabled,
  children,
  className = "",
  ...props
}: AuthSubmitButtonProps) {
  return (
    <button
      {...props}
      type="submit"
      disabled={loading || disabled}
      aria-busy={loading}
      className={`h-9 w-full rounded-md bg-brand-500 px-4 text-[14px] font-bold text-ink-900 transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {loading ? loadingLabel : children}
    </button>
  );
}
