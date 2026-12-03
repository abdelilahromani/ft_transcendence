import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { currentUserQueryOptions } from "../hooks/useCurrentUser";

export default function NotFound() {
  const { data: currentUser, isPending } = useQuery({
    ...currentUserQueryOptions,
    refetchInterval: false,
  });

  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink-50 px-5 py-12 text-ink-900">
      <section
        role="main"
        className="w-full max-w-lg rounded-2xl border border-ink-200 bg-white px-6 py-10 text-center shadow-sm sm:px-10"
      >
        <p className="font-mono text-sm font-semibold tracking-[0.25em] text-brand-700">
          404
        </p>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-4 text-sm leading-6 text-ink-600">
          This address does not match a TeamRoom page. Check the link or return to a page you know.
        </p>
        {isPending ? (
          <p role="status" className="mt-8 text-sm text-ink-600">
            Checking your session...
          </p>
        ) : (
          <Link
            to={currentUser ? "/app" : "/"}
            className="mt-8 inline-flex rounded-lg bg-brand-500 px-5 py-3 text-sm font-semibold text-ink-900 transition hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            {currentUser ? "Go to dashboard" : "Go to home"}
          </Link>
        )}
      </section>
    </div>
  );
}
