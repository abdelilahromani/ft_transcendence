import { type FormEvent, useEffect, useState } from "react";
import {
  Check,
  Inbox,
  Search,
  UserRound,
  X,
} from "lucide-react";
import {
  useAdminAccessRequests,
  useApproveAdminAccessRequest,
  useRejectAdminAccessRequest,
} from "../../hooks/useAdminAccessRequests";
import type {
  AdminAccessRequest,
  AdminAccessRequestStatus,
} from "../../types/adminAccessRequest";
import {
  getApiErrorMessage,
  getApiFieldError,
  getApiFormError,
} from "../../utils/apiClient";
import AdminPagination from "./AdminPagination";

type RequestStatusFilter = AdminAccessRequestStatus | "ALL";
type ReviewAction = {
  request: AdminAccessRequest;
  decision: "approve" | "reject";
};

const statusFilters: RequestStatusFilter[] = [
  "PENDING",
  "ALL",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
];

const statusStyles: Record<AdminAccessRequestStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
  CANCELLED: "border-gray-200 bg-gray-50 text-[#55556e]",
};

export default function AdminAccessRequestsPanel() {
  const [status, setStatus] = useState<RequestStatusFilter>("PENDING");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reviewAction, setReviewAction] = useState<ReviewAction | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const requestsQuery = useAdminAccessRequests({
    status: status === "ALL" ? undefined : status,
    search: search || undefined,
    page,
    limit: 10,
  });
  const approveRequest = useApproveAdminAccessRequest();
  const rejectRequest = useRejectAdminAccessRequest();
  const requests = requestsQuery.data?.requests ?? [];
  const pagination = requestsQuery.data?.pagination;

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function openReview(
    request: AdminAccessRequest,
    decision: ReviewAction["decision"],
  ) {
    approveRequest.reset();
    rejectRequest.reset();
    setReviewNote("");
    setReviewAction({ request, decision });
  }

  async function confirmReview() {
    if (!reviewAction) {
      return;
    }

    const variables = {
      requestId: reviewAction.request.id,
      data: reviewNote.trim() ? { reviewNote: reviewNote.trim() } : undefined,
    };

    try {
      if (reviewAction.decision === "approve") {
        await approveRequest.mutateAsync(variables);
      } else {
        await rejectRequest.mutateAsync(variables);
      }
      setReviewAction(null);
    } catch {
      return;
    }
  }

  const reviewMutation =
    reviewAction?.decision === "approve" ? approveRequest : rejectRequest;
  const reviewNoteError = reviewMutation.isError
    ? getApiFieldError(reviewMutation.error, "reviewNote")
    : undefined;
  const reviewFormError = reviewMutation.isError
    ? getApiFormError(
        reviewMutation.error,
        "Could not review this request.",
      )
    : undefined;

  return (
    <section aria-labelledby="admin-requests-title" className="mt-7">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="admin-requests-title" className="text-xl font-bold text-[#19192f]">
            Access request ledger
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#55556e]">
            Approval promotes a USER account to ADMIN. System Admin access is
            never granted by this workflow. Every decision is recorded.
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-sm gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search Admin access requests</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#77778c]"
              size={15}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              maxLength={100}
              placeholder="Search user, email, or reason"
              className="h-9 w-full rounded-md border border-[#cfd3da] bg-white pr-3 pl-9 text-sm focus:border-[#c2410c] focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="h-9 rounded-md border border-[#cfd3da] bg-white px-3 text-sm font-bold text-[#19192f] hover:bg-gray-50"
          >
            Search
          </button>
        </form>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Filter requests by status">
        {statusFilters.map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={status === filter}
            onClick={() => {
              setStatus(filter);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2410c]/35 focus-visible:ring-offset-2 ${
              status === filter
                ? "border-[#11111d] bg-[#11111d] text-white shadow-sm"
                : "border-gray-200 bg-white text-[#55556e] hover:border-gray-300 hover:bg-gray-50"
            }`}
          >
            {formatStatus(filter)}
          </button>
        ))}
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white">
        {requestsQuery.isPending ? (
          <RequestListLoading />
        ) : requestsQuery.isError ? (
          <RequestListError
            error={requestsQuery.error}
            onRetry={() => void requestsQuery.refetch()}
          />
        ) : requests.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Inbox className="mx-auto text-gray-400" size={26} aria-hidden="true" />
            <p className="mt-3 font-bold text-[#19192f]">No matching requests</p>
            <p className="mt-1 text-sm text-[#55556e]">
              New requests will appear here when they match this view.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {requests.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                onApprove={() => openReview(request, "approve")}
                onReject={() => openReview(request, "reject")}
              />
            ))}
          </div>
        )}
        {pagination && (
          <AdminPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            label="request"
            onPageChange={setPage}
          />
        )}
      </div>

      {reviewAction && (
        <ReviewRequestModal
          action={reviewAction}
          note={reviewNote}
          isPending={reviewMutation.isPending}
          noteError={reviewNoteError}
          formError={reviewFormError}
          onNoteChange={(value) => {
            setReviewNote(value);
            approveRequest.reset();
            rejectRequest.reset();
          }}
          onConfirm={() => void confirmReview()}
          onClose={() => setReviewAction(null)}
        />
      )}
    </section>
  );
}

function RequestRow({
  request,
  onApprove,
  onReject,
}: {
  request: AdminAccessRequest;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <article className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#19192f] text-sm font-bold text-white">
          {request.requester.avatarUrl ? (
            <img
              src={request.requester.avatarUrl}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <UserRound size={18} aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-bold text-[#19192f]">
              {request.requester.username}
            </h3>
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusStyles[request.status]}`}>
              {formatStatus(request.status)}
            </span>
          </div>
          <p className="truncate text-sm text-[#77778c]">
            {request.requester.email}
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#3f3f57]">
            {request.reason}
          </p>
          <p className="mt-2 font-mono text-[11px] text-[#77778c]">
            Submitted {formatDate(request.createdAt)}
            {request.reviewedBy && (
              <> · Reviewed by {request.reviewedBy.username}</>
            )}
          </p>
          {request.reviewNote && (
            <p className="mt-2 text-xs leading-5 text-[#55556e]">
              Review note: {request.reviewNote}
            </p>
          )}
        </div>
      </div>

      {request.status === "PENDING" && (
        <div className="flex gap-2 pl-13 lg:pl-0">
          <button
            type="button"
            onClick={onReject}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-sm font-bold text-[#19192f] hover:bg-gray-50"
          >
            <X size={15} aria-hidden="true" />
            Reject
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[#FF6B35] px-3 text-sm font-bold text-[#19192f] hover:bg-[#E85A2A]"
          >
            <Check size={15} aria-hidden="true" />
            Approve
          </button>
        </div>
      )}
    </article>
  );
}

function ReviewRequestModal({
  action,
  note,
  isPending,
  noteError,
  formError,
  onNoteChange,
  onConfirm,
  onClose,
}: {
  action: ReviewAction;
  note: string;
  isPending: boolean;
  noteError?: string;
  formError?: string;
  onNoteChange: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const approving = action.decision === "approve";

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPending) {
        onClose();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isPending, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-request-title"
        aria-describedby="review-request-description"
        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
      >
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
          Access decision
        </p>
        <h2 id="review-request-title" className="mt-2 text-xl font-bold text-[#19192f]">
          {approving ? "Approve" : "Reject"} {action.request.requester.username}
        </h2>
        <p
          id="review-request-description"
          className="mt-2 text-sm leading-6 text-[#55556e]"
        >
          {approving
            ? "Approval immediately promotes this account to ADMIN for team creation and administration."
            : "Rejection keeps the account as USER. The requester may submit another request later."}
        </p>

        <div className="mt-5 rounded-lg border border-gray-200 bg-[#f8f8fa] px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#77778c]">
              Request reason
            </p>
            <p className="truncate text-xs text-[#77778c]">
              {action.request.requester.email}
            </p>
          </div>
          <p className="mt-2 text-sm leading-6 text-[#3f3f57]">
            {action.request.reason}
          </p>
        </div>

        <label htmlFor="admin-review-note" className="mt-5 block text-[13px] font-bold text-[#19192f]">
          Review note <span className="font-normal text-[#77778c]">(optional)</span>
        </label>
        <textarea
          id="admin-review-note"
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          rows={4}
          maxLength={1000}
          autoFocus
          aria-invalid={noteError ? "true" : undefined}
          aria-describedby={noteError ? "admin-review-note-error" : undefined}
          placeholder="Add context for this decision."
          className={`mt-2 w-full resize-y rounded-lg border px-3 py-2.5 text-sm leading-6 focus:outline-none ${
            noteError
              ? "border-red-500 focus:border-red-500"
              : "border-[#cfd3da] focus:border-[#c2410c]"
          }`}
        />
        <div className="mt-1 flex items-start justify-between gap-3">
          {noteError ? (
            <p
              id="admin-review-note-error"
              role="alert"
              className="text-sm text-red-600"
            >
              {noteError}
            </p>
          ) : (
            <span />
          )}
          <p className="shrink-0 font-mono text-[11px] text-[#77778c]">
            {note.length}/1000
          </p>
        </div>

        {formError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {formError}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="h-9 rounded-md border border-gray-300 bg-white px-4 text-sm font-bold text-[#19192f] hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`h-9 rounded-md px-4 text-sm font-bold disabled:opacity-50 ${
              approving
                ? "bg-[#FF6B35] text-[#19192f] hover:bg-[#E85A2A]"
                : "bg-red-600 text-white hover:bg-red-700"
            }`}
          >
            {isPending
              ? "Saving decision..."
              : approving
                ? "Approve access"
                : "Reject request"}
          </button>
        </div>
      </div>
    </div>
  );
}

function RequestListLoading() {
  return (
    <div className="divide-y divide-gray-200" aria-label="Loading Admin access requests">
      {[1, 2, 3].map((item) => (
        <div key={item} className="animate-pulse p-5">
          <div className="h-4 w-40 rounded bg-gray-100" />
          <div className="mt-3 h-3 w-64 max-w-full rounded bg-gray-100" />
          <div className="mt-4 h-10 max-w-2xl rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

function RequestListError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p role="alert" className="font-bold text-[#19192f]">
        Could not load access requests
      </p>
      <p className="mt-2 text-sm text-[#55556e]">
        {getApiErrorMessage(error, "Try loading this list again.")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-md border border-gray-300 px-3 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
      >
        Try again
      </button>
    </div>
  );
}

function formatStatus(status: RequestStatusFilter) {
  if (status === "ALL") return "All";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
