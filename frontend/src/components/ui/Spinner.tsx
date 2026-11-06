type SpinnerProps = {
  size?: "sm" | "md" | "lg";
  label?: string;
  showLabel?: boolean;
  className?: string;
};

const sizeClasses = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-9 w-9 border-[3px]",
};

export default function Spinner({
  size = "md",
  label = "Loading",
  showLabel = false,
  className = "",
}: SpinnerProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 text-sm text-muted ${className}`}
      role="status"
    >
      <span
        className={`${sizeClasses[size]} animate-spin rounded-full border-brand/25 border-t-brand`}
        aria-hidden="true"
      />
      <span className={showLabel ? "" : "sr-only"}>{label}</span>
    </span>
  );
}
