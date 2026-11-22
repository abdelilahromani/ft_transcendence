
import { useState } from "react";
import type { InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
};

export default function AuthField({
  id,
  label,
  type = "text",
  className = "",
  ...props
}: AuthFieldProps) {
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === "password";

  const inputType =
    isPassword && showPassword ? "text" : type;

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className="text-[13px] font-bold text-[#1a1a2e]"
      >
        {label}
      </label>

      <div className="relative">
        <input
          {...props}
          id={id}
          type={inputType}
          className={`h-9 w-full rounded-md border border-[#cfd3da] bg-white px-2.5 text-[14px] text-[#1a1a2e] placeholder:text-[#75758c] focus:border-[#c2410c] focus:outline-none focus:ring-2 focus:ring-[#c2410c]/30 ${
            isPassword ? "pr-10" : ""
          } ${className}`}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? "Hide password" : "Show password"
            }
            aria-pressed={showPassword}
            className="absolute right-1 top-1 flex size-7 items-center justify-center rounded text-[#5a5a72] hover:bg-gray-100"
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
