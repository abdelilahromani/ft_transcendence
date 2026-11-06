export type NavIconName =
  | "home"
  | "teams"
  | "tasks"
  | "messages"
  | "people"
  | "developer"
  | "admin"
  | "overview"
  | "members"
  | "profile";

type NavIconProps = {
  name: NavIconName;
  className?: string;
};

export default function NavIcon({ name, className = "" }: NavIconProps) {
  const commonProps = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (name === "home") {
    return (
      <svg {...commonProps}>
        <path d="m4 10 8-6 8 6v9H4z" />
        <path d="M9 19v-6h6v6" />
      </svg>
    );
  }

  if (name === "teams") {
    return (
      <svg {...commonProps}>
        <circle cx="8" cy="8" r="3" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M3.5 19c.5-3.4 2-5 4.5-5s4 1.6 4.5 5M13 15c1-.9 2.1-1.3 3.5-1.3 2.2 0 3.5 1.3 4 4" />
      </svg>
    );
  }

  if (name === "tasks") {
    return (
      <svg {...commonProps}>
        <rect x="5" y="4" width="14" height="16" rx="2" />
        <path d="m8 10 1.5 1.5L12 9M14 11h2M8 16h8" />
      </svg>
    );
  }

  if (name === "messages") {
    return (
      <svg {...commonProps}>
        <path d="M5 5h14v11H9l-4 3z" />
        <path d="M8 9h8M8 12h5" />
      </svg>
    );
  }

  if (name === "people" || name === "members") {
    return (
      <svg {...commonProps}>
        <circle cx="9" cy="8" r="3" />
        <path d="M4 19c.5-3.5 2.2-5 5-5s4.5 1.5 5 5M15 6.5a2.5 2.5 0 0 1 0 5M16 14c2.2.2 3.5 1.5 4 4" />
      </svg>
    );
  }

  if (name === "developer") {
    return (
      <svg {...commonProps}>
        <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
      </svg>
    );
  }

  if (name === "admin") {
    return (
      <svg {...commonProps}>
        <path d="M12 3 5 6v5c0 4.4 2.6 7.6 7 10 4.4-2.4 7-5.6 7-10V6z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }

  if (name === "overview") {
    return (
      <svg {...commonProps}>
        <rect x="4" y="4" width="6" height="6" rx="1" />
        <rect x="14" y="4" width="6" height="6" rx="1" />
        <rect x="4" y="14" width="6" height="6" rx="1" />
        <rect x="14" y="14" width="6" height="6" rx="1" />
      </svg>
    );
  }

  return (
    <svg {...commonProps}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 21c.7-4.6 3-7 7-7s6.3 2.4 7 7" />
    </svg>
  );
}
