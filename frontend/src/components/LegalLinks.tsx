import { Link } from "react-router-dom";

export default function LegalLinks() {
  return (
    <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1 py-4 text-xs text-ink-600">
      <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
      <Link to="/terms" className="hover:underline">Terms of Service</Link>
    </nav>
  );
}
