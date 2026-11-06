import type { HTMLAttributes, ReactNode } from "react";

type SectionLabelProps = HTMLAttributes<HTMLParagraphElement> & {
  children: ReactNode;
};

export default function SectionLabel({
  children,
  className = "",
  ...props
}: SectionLabelProps) {
  return (
    <p
      {...props}
      className={`font-mono text-[11px] font-semibold uppercase tracking-[var(--tr-tracking-label)] text-muted ${className}`}
    >
      {children}
    </p>
  );
}
