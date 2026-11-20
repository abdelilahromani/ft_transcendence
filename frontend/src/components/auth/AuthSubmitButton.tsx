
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
      className={`h-9 w-full rounded-md bg-[#FF6B35] px-4 text-[14px] font-bold text-[#1a1a2e] transition-colors hover:bg-[#E85A2A] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {loading ? loadingLabel : children}
    </button>
  );
}
