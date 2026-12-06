import { Link, useLocation } from "react-router-dom";

type LegalLinksProps = {
  className?: string;
};

export default function LegalLinks({ className = "" }: LegalLinksProps) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  return (
    <nav
      aria-label="Legal information"
      className={`flex flex-wrap gap-5 text-sm ${className}`.trim()}
    >
      <Link
        to="/privacy"
        state={{ returnTo }}
        className="text-ink-600 hover:text-brand-700"
      >
        Privacy Policy
      </Link>
      <Link
        to="/terms"
        state={{ returnTo }}
        className="text-ink-600 hover:text-brand-700"
      >
        Terms of Service
      </Link>
    </nav>
  );
}
