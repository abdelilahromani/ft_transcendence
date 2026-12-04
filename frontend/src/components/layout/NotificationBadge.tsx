type NotificationBadgeProps = {
  count: number;
  label: string;
  className?: string;
};

export default function NotificationBadge({
  count,
  label,
  className = "",
}: NotificationBadgeProps) {
  if (count <= 0) return null;

  return (
    <span
      className={`flex min-w-5 items-center justify-center rounded-full bg-brand-50 px-1.5 text-[10px] font-bold text-brand-700 ${className}`}
      aria-label={`${count} ${label}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
