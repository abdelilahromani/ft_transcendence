import { Link, useSearchParams } from "react-router-dom";
import AdminPagination from "../../components/admin/AdminPagination";
import { useMyAdminAccessReviews } from "../../hooks/useAdminAccessRequests";

export default function AdminAccessReviews() {
  const [params, setParams] = useSearchParams();
  const requestId = params.get("requestId") || undefined;
  const filter = params.get("status");
  const status = filter === "APPROVED" || filter === "REJECTED" ? filter : undefined;
  const pageNumber = Number(params.get("page"));
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  const reviews = useMyAdminAccessReviews({ requestId, status, page });
  const pagination = reviews.data?.pagination;

  return (
    <section className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <header className="border-b border-ink-200 pb-8">
        <Link to="/app/profile" className="text-sm font-semibold text-brand-700 hover:underline">
          Back to profile
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-ink-900">
          {requestId ? "Admin access decision" : "Admin access decision history"}
        </h1>
      </header>
      {reviews.isPending ? (
        <p role="status" className="mt-6 text-sm text-ink-600">Loading decisions…</p>
      ) : reviews.isError ? (
        <p role="alert" className="mt-6 text-sm text-red-700">Could not load Admin access decisions.</p>
      ) : reviews.data.requests.length === 0 ? (
        <p className="mt-6 text-sm text-ink-600">
          {requestId ? "This decision is unavailable." : "No matching decisions."}
        </p>
      ) : (
        <div className="mt-6 overflow-hidden rounded-xl border border-ink-200 bg-white">
          <ul className="divide-y divide-ink-200">
            {reviews.data.requests.map((request) => (
              <li key={request.id} className="space-y-2 p-5">
                <h2 className="font-bold text-ink-900">
                  {request.status === "APPROVED" ? "Request approved" : "Request declined"}
                </h2>
                {request.reviewedAt && (
                  <time dateTime={request.reviewedAt} className="block text-xs text-ink-500">
                    {new Date(request.reviewedAt).toLocaleString()}
                  </time>
                )}
                <p className="break-words text-sm text-ink-600">Request reason: {request.reason}</p>
                {request.reviewNote && (
                  <p className="break-words rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-700">
                    Review note: {request.reviewNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {pagination && pagination.totalPages > 1 && (
            <AdminPagination
              {...pagination}
              label="decision"
              onPageChange={(next) => {
                const updated = new URLSearchParams(params);
                updated.set("page", String(next));
                setParams(updated);
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}
