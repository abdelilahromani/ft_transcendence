import type { FeedbackTone } from "./feedbackStyles";

type FeedbackIconProps = {
  tone: FeedbackTone;
  className?: string;
};

export default function FeedbackIcon({
  tone,
  className = "",
}: FeedbackIconProps) {
  if (tone === "success") {
    return (
      <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="m5 10 3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (tone === "warning") {
    return (
      <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M10 6v5M10 14.5v.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M9 3.8 2.8 15a1.2 1.2 0 0 0 1 1.8h12.4a1.2 1.2 0 0 0 1-1.8L11 3.8a1.1 1.1 0 0 0-2 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    );
  }

  if (tone === "danger") {
    return (
      <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="m7 7 6 6M13 7l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }

  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 9v5M10 5.5v.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
