type TeamMarkProps = {
  size?: "sm" | "md" | "lg";
  onDark?: boolean;
  title?: string;
  className?: string;
};

const sizeClasses = {
  sm: "h-5 w-5",
  md: "h-6 w-6",
  lg: "h-9 w-9",
};

export default function TeamMark({
  size = "md",
  onDark = false,
  title,
  className = "",
}: TeamMarkProps) {
  const outerColour = onDark
    ? "var(--tr-color-text-on-dark)"
    : "var(--tr-color-navy-900)";

  return (
    <svg
      className={`${sizeClasses[size]} shrink-0 ${className}`}
      viewBox="0 0 24 24"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <circle cx="12" cy="3" r="2.5" fill={outerColour} />
      <circle cx="3" cy="12" r="2.5" fill="var(--tr-color-yellow-400)" />
      <circle cx="12" cy="12" r="4.5" fill="var(--tr-color-orange-500)" />
      <circle cx="21" cy="12" r="2.5" fill={outerColour} />
      <circle cx="12" cy="21" r="2.5" fill="var(--tr-color-sky-400)" />
    </svg>
  );
}
