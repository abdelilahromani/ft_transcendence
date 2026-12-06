import { Link, useLocation } from "react-router-dom";

export type LegalSection = {
  title: string;
  paragraphs: string[];
};

type LegalPageProps = {
  title: string;
  introduction: string;
  sections: LegalSection[];
  relatedPage: {
    label: string;
    to: string;
  };
};

export default function LegalPage({
  title,
  introduction,
  sections,
  relatedPage,
}: LegalPageProps) {
  const location = useLocation();
  const savedReturnTo = (location.state as { returnTo?: unknown } | null)
    ?.returnTo;
  const returnTo =
    typeof savedReturnTo === "string" &&
    (savedReturnTo === "/" ||
      /^\/login(?:$|[?#])/.test(savedReturnTo) ||
      /^\/app(?:$|[/?#])/.test(savedReturnTo))
      ? savedReturnTo
      : "/";
  const backLabel =
    returnTo === "/"
      ? "Back to home"
      : returnTo.startsWith("/login")
        ? "Back to sign in"
        : "Back to app";

  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      <header className="border-b border-ink-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-5">
          <Link to={returnTo} className="font-bold hover:text-brand-700">
            TeamRoom
          </Link>

          <Link to={returnTo} className="text-sm text-ink-600 hover:text-brand-700">
            {backLabel}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">
          TeamRoom
        </p>

        <h1 className="mt-3 text-4xl font-bold tracking-tight">
          {title}
        </h1>

        <p className="mt-5 max-w-2xl leading-7 text-ink-600">
          {introduction}
        </p>

        <div className="mt-12 space-y-10 border-t border-ink-200 pt-10">
          {sections.map((section, index) => (
            <section
              key={section.title}
              className="grid gap-3 sm:grid-cols-[2rem_1fr]"
            >
              <span className="pt-1 text-sm font-bold text-brand-700">
                {String(index + 1).padStart(2, "0")}
              </span>

              <div>
                <h2 className="text-xl font-bold">{section.title}</h2>

                <div className="mt-3 space-y-3 leading-7 text-ink-600">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>

        <div className="mt-12 border-t border-ink-200 pt-6 text-sm">
          See also{" "}
          <Link
            to={relatedPage.to}
            state={{ returnTo }}
            className="font-semibold text-brand-700 hover:underline"
          >
            {relatedPage.label}
          </Link>
          .
        </div>
      </main>
    </div>
  );
}
