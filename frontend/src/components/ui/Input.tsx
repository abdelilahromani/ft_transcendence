import type { InputHTMLAttributes } from "react";
import { fieldBaseClasses, getFieldBorderClasses } from "./fieldStyles";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  error?: boolean;
};

export default function Input({
  error = false,
  className = "",
  "aria-invalid": ariaInvalid,
  ...props
}: InputProps) {
  const classes = [
    fieldBaseClasses,
    getFieldBorderClasses(error),
    "h-10 px-3",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <input
      {...props}
      className={classes}
      aria-invalid={error ? true : ariaInvalid}
    />
  );
}
