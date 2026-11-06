import type { TextareaHTMLAttributes } from "react";
import { fieldBaseClasses, getFieldBorderClasses } from "./fieldStyles";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  error?: boolean;
};

export default function Textarea({
  error = false,
  className = "",
  rows = 4,
  "aria-invalid": ariaInvalid,
  ...props
}: TextareaProps) {
  const classes = [
    fieldBaseClasses,
    getFieldBorderClasses(error),
    "min-h-24 resize-y px-3 py-2.5 leading-6",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <textarea
      {...props}
      rows={rows}
      className={classes}
      aria-invalid={error ? true : ariaInvalid}
    />
  );
}
