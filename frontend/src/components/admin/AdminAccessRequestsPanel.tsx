import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Inbox,
  Search,
  UserRound,
  X,
} from "lucide-react";
import {
  invalidateAdminAccessRequestLists,
  synchronizeAdminAccessRequestCaches,
  useAdminAccessRequests,
  useApproveAdminAccessRequest,
  useRejectAdminAccessRequest,
} from "../../hooks/useAdminAccessRequests";
import {
  adminAccessRequestKeys,
  adminAccessVerificationKeys,
} from "../../queryKeys/adminAccessRequestQueryKeys";
import type {
  AdminAccessRequest,
  AdminAccessRequestStatus,
} from "../../types/adminAccessRequest";
import {
  ApiError,
  getApiErrorMessage,
  getApiFieldError,
  getApiFormError,
  shouldVerifyMutationResult,
} from "../../utils/apiClient";
import { getAdminAccessRequest } from "../../utils/adminAccessRequestApi";
import AdminPagination from "./AdminPagination";
import AdminDialog from "./AdminDialog";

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
  CANCELLED: "border-ink-200 bg-ink-50 text-ink-600",
};

export default function AdminAccessRequestsPanel() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RequestStatusFilter>("PENDING");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reviewAction, setReviewAction] = useState<ReviewAction | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [closedReview, setClosedReview] = useState<{
    requestId: AdminAccessRequest["id"];
    request: AdminAccessRequest | null;
  } | null>(null);
  const reviewMessage = closedReview ? closedReviewMessage(closedReview.request) : "";
  const ledgerHeading = useRef<HTMLHeadingElement>(null);
  const reviewCompleted = useRef(false);
  useLayoutEffect(() => {
    if (!reviewAction && (reviewMessage || reviewCompleted.current)) {
      ledgerHeading.current?.focus();
      reviewCompleted.current = false;
    }
  }, [reviewAction, reviewMessage]);
  useEffect(() => {
    if (!closedReview) return;
    queryClient.setQueryData(adminAccessVerificationKeys.review(closedReview.requestId), false);
    if (closedReview.request) {
      void synchronizeAdminAccessRequestCaches(queryClient, closedReview.request);
    } else {
      void invalidateAdminAccessRequestLists(queryClient);
    }
  }, [queryClient, closedReview]);
  const requestsQuery = useAdminAccessRequests({
    status: status === "ALL" ? undefined : status,
    search: search || undefined,
    page,
    limit: 10,
  });
  const approveRequest = useApproveAdminAccessRequest();
  const rejectRequest = useRejectAdminAccessRequest();
  const reviewMutation =
    reviewAction?.decision === "approve" ? approveRequest : rejectRequest;
  const reviewRequestId = reviewAction?.request.id;
  const reviewTarget = useQuery({
    queryKey: adminAccessRequestKeys.reviewTarget(reviewRequestId),
    queryFn: reviewRequestId ? () => getAdminAccessRequest(reviewRequestId) : skipToken,
  });
  const { data: needsReviewCheck = false } = useQuery<boolean>({
    queryKey: adminAccessVerificationKeys.review(reviewRequestId),
    queryFn: skipToken,
  });
  const reviewStatusCheck = useMutation({
    networkMode: "always",
    mutationFn: getAdminAccessRequest,
    onSuccess: (request, requestId) => {
      queryClient.setQueryData(adminAccessRequestKeys.reviewTarget(requestId), request);
      if (request?.status !== "PENDING") {
        setReviewAction(null);
        setClosedReview({ requestId, request });
      } else {
        queryClient.setQueryData(adminAccessVerificationKeys.review(requestId), false);
      }
    },
  });
  const checkingReview = reviewStatusCheck.isPending || reviewTarget.isFetching;
  const reviewBusy = reviewMutation.isPending || checkingReview;
  if (
    reviewAction &&
    !reviewBusy &&
    reviewTarget.data !== undefined &&
    reviewTarget.data?.status !== "PENDING"
  ) {
    setReviewAction(null);
    setClosedReview({ requestId: reviewAction.request.id, request: reviewTarget.data });
  }
  const requests = (requestsQuery.data?.requests ?? []).flatMap((request) => {
    if (request.id !== closedReview?.requestId) return [request];
    const latest = closedReview.request;
    return latest && (status === "ALL" || latest.status === status) ? [latest] : [];
  });
  const pagination = requestsQuery.data?.pagination;
  const lastPage = Math.max(1, pagination?.totalPages ?? 1);
  const outOfRangeResponse = pagination && pagination.page > lastPage;
  const isLoadingList =
    requestsQuery.isPending ||
    requestsQuery.isPlaceholderData ||
    outOfRangeResponse;
  if (pagination && !requestsQuery.isPlaceholderData && page > lastPage) {
    setPage(lastPage);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function openReview(
    request: AdminAccessRequest,
    decision: ReviewAction["decision"],
  ) {
    const targetKey = adminAccessRequestKeys.reviewTarget(request.id);
    if (queryClient.getQueryData(targetKey) === undefined) {
      queryClient.setQueryData(targetKey, request, {
        updatedAt: requestsQuery.dataUpdatedAt,
      });
    }
    approveRequest.reset();
    rejectRequest.reset();
    reviewStatusCheck.reset();
    reviewCompleted.current = false;
    setClosedReview(null);
    setReviewNote("");
    setReviewAction({ request, decision });
  }

  async function confirmReview() {
    if (!reviewAction || reviewBusy) {
      return;
    }

    if (needsReviewCheck) {
      reviewStatusCheck.mutate(reviewAction.request.id);
      return;
    }

    const variables = {
      requestId: reviewAction.request.id,
      data: reviewNote.trim() ? { reviewNote: reviewNote.trim() } : undefined,
    };

    try {
      const reviewed = await reviewMutation.mutateAsync(variables);
      queryClient.setQueryData(
        adminAccessRequestKeys.reviewTarget(variables.requestId),
        reviewed,
      );
      reviewCompleted.current = true;
      setReviewAction(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        queryClient.setQueryData(
          adminAccessRequestKeys.reviewTarget(variables.requestId),
          null,
        );
        setReviewAction(null);
        setClosedReview({ requestId: variables.requestId, request: null });
      } else if (
        shouldVerifyMutationResult(error) ||
        (error instanceof ApiError && error.status === 409)
      ) {
        queryClient.setQueryData(
          adminAccessVerificationKeys.review(variables.requestId),
          true,
        );
        reviewStatusCheck.mutate(variables.requestId);
      }
    }
  }

  const reviewNoteError = reviewMutation.isError
    ? getApiFieldError(reviewMutation.error, "reviewNote")
    : undefined;
  const reviewFormError = checkingReview
    ? undefined
    : needsReviewCheck
      ? "Could not verify whether the decision was saved. Check the request status to continue."
      : reviewMutation.isError
        ? getApiFormError(reviewMutation.error, "Could not review this request.")
        : undefined;

  let confirmLabel =
    reviewAction?.decision === "approve" ? "Approve access" : "Reject request";
  if (reviewMutation.isPending) confirmLabel = "Saving decision...";
  if (needsReviewCheck) confirmLabel = "Check status";
  if (checkingReview) confirmLabel = "Checking status...";

  return (
    <section aria-labelledby="admin-requests-title" className="mt-7">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2
            ref={ledgerHeading}
            id="admin-requests-title"
            tabIndex={-1}
            className="text-xl font-bold text-ink-900"
          >
            Access request ledger
          </h2>
          <p className="mt-1 text-sm leading-6 text-ink-600">
            Approval promotes a USER account to ADMIN. System Admin access is
            never granted by this workflow. Every decision is recorded.
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-sm gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search Admin access requests</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500"
              size={15}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              maxLength={100}
              placeholder="Search user, email, or reason"
              className="h-9 w-full rounded-md border border-ink-300 bg-white pr-3 pl-9 text-sm focus:border-brand-700 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="h-9 rounded-md border border-ink-300 bg-white px-3 text-sm font-bold text-ink-900 hover:bg-ink-50"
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
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/35 focus-visible:ring-offset-2 ${
              status === filter
                ? "border-ink-950 bg-ink-950 text-white shadow-sm"
                : "border-ink-200 bg-white text-ink-600 hover:border-ink-300 hover:bg-ink-50"
            }`}
          >
            {formatStatus(filter)}
          </button>
        ))}
      </div>

      {reviewMessage && (
        <p role="status" className="mt-5 text-sm text-ink-700">
          {reviewMessage}
        </p>
      )}
      <div className="mt-5 overflow-hidden rounded-xl border border-ink-200 bg-white">
        {isLoadingList ? (
          <RequestListLoading />
        ) : requestsQuery.isError ? (
          <RequestListError
            error={requestsQuery.error}
            onRetry={() => void requestsQuery.refetch()}
          />
        ) : requests.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Inbox className="mx-auto text-ink-400" size={26} aria-hidden="true" />
            <p className="mt-3 font-bold text-ink-900">No matching requests</p>
            <p className="mt-1 text-sm text-ink-600">
              New requests will appear here when they match this view.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-ink-200">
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
        {pagination && !isLoadingList && (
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
          action={{ ...reviewAction, request: reviewTarget.data ?? reviewAction.request }}
          note={reviewNote}
          isPending={reviewBusy}
          editingLocked={reviewMutation.isPending || reviewStatusCheck.isPending}
          confirmLabel={confirmLabel}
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

function closedReviewMessage(request: AdminAccessRequest | null) {
  return request
    ? `This request is already ${request.status.toLowerCase()}.`
    : "This request is no longer available.";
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
    <article className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-sm font-bold text-white">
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
            <h3 className="truncate font-bold text-ink-900">
              {request.requester.username}
            </h3>
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusStyles[request.status]}`}>
              {formatStatus(request.status)}
            </span>
          </div>
          <p className="truncate text-sm text-ink-500">
            {request.requester.email}
          </p>
          <p className="mt-3 max-w-2xl wrap-anywhere text-sm leading-6 text-ink-700">
            {request.reason}
          </p>
          <p className="mt-2 font-mono text-[11px] text-ink-500">
            Submitted {formatDate(request.createdAt)}
            {request.reviewedBy && (
              <> · Reviewed by {request.reviewedBy.username}</>
            )}
          </p>
          {request.reviewNote && (
            <p className="mt-2 wrap-anywhere text-xs leading-5 text-ink-600">
              Review note: {request.reviewNote}
            </p>
          )}
        </div>
      </div>

      {request.status === "PENDING" && (
        <div className="flex flex-wrap gap-2 pl-13 lg:pl-0">
          <button
            type="button"
            onClick={onReject}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-ink-300 bg-white px-3 text-sm font-bold text-ink-900 hover:bg-ink-50"
          >
            <X size={15} aria-hidden="true" />
            Reject
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-brand-500 px-3 text-sm font-bold text-ink-900 hover:bg-brand-600"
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
  editingLocked,
  confirmLabel,
  noteError,
  formError,
  onNoteChange,
  onConfirm,
  onClose,
}: {
  action: ReviewAction;
  note: string;
  isPending: boolean;
  editingLocked: boolean;
  confirmLabel: string;
  noteError?: string;
  formError?: string;
  onNoteChange: (value: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const approving = action.decision === "approve";

  return (
    <AdminDialog
      titleId="review-request-title"
      descriptionId="review-request-description"
      busy={isPending}
      onClose={onClose}
      className="max-w-lg overflow-y-auto px-4 pt-4 sm:px-6 sm:pt-6"
    >
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-brand-700">
        Access decision
      </p>
      <h2
        id="review-request-title"
        tabIndex={-1}
        data-dialog-initial-focus
        className="mt-2 text-xl font-bold text-ink-900 outline-none"
      >
        {approving ? "Approve" : "Reject"} {action.request.requester.username}
      </h2>
      <p
        id="review-request-description"
        className="mt-2 text-sm leading-6 text-ink-600"
      >
        {approving
          ? "Approval immediately promotes this account to ADMIN for team creation and administration."
          : "Rejection keeps the account as USER. The requester may submit another request later."}
      </p>

      <div className="mt-5 rounded-lg border border-ink-200 bg-ink-50 px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-500">
            Request reason
          </p>
          <p className="truncate text-xs text-ink-500">
            {action.request.requester.email}
          </p>
        </div>
        <p className="mt-2 wrap-anywhere text-sm leading-6 text-ink-700">
          {action.request.reason}
        </p>
      </div>

      <label htmlFor="admin-review-note" className="mt-5 block text-[13px] font-bold text-ink-900">
        Review note <span className="font-normal text-ink-500">(optional)</span>
      </label>
      <textarea
        id="admin-review-note"
        value={note}
        onChange={(event) => onNoteChange(event.target.value)}
        disabled={editingLocked}
        rows={4}
        maxLength={1000}
        aria-invalid={noteError ? "true" : undefined}
        aria-describedby={noteError ? "admin-review-note-error" : undefined}
        placeholder="Add context for this decision."
        className={`mt-2 w-full resize-y rounded-lg border px-3 py-2.5 text-sm leading-6 focus:outline-none ${
          noteError
            ? "border-red-500 focus:border-red-500"
            : "border-ink-300 focus:border-brand-700"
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
        <p className="shrink-0 font-mono text-[11px] text-ink-500">
          {note.length}/1000
        </p>
      </div>

      {formError && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {formError}
        </p>
      )}

      <div className="sticky bottom-0 mt-2 flex flex-wrap justify-end gap-2 bg-white py-4">
        <button
          type="button"
          disabled={isPending}
          onClick={onClose}
          className="h-9 rounded-md border border-ink-300 bg-white px-4 text-sm font-bold text-ink-900 hover:bg-ink-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={onConfirm}
          className={`h-9 rounded-md px-4 text-sm font-bold disabled:opacity-50 ${
            approving
              ? "bg-brand-500 text-ink-900 hover:bg-brand-600"
              : "bg-red-600 text-white hover:bg-red-700"
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </AdminDialog>
  );
}

function RequestListLoading() {
  return (
    <div className="divide-y divide-ink-200" aria-label="Loading Admin access requests">
      {[1, 2, 3].map((item) => (
        <div key={item} className="animate-pulse p-5">
          <div className="h-4 w-40 rounded bg-ink-100" />
          <div className="mt-3 h-3 w-64 max-w-full rounded bg-ink-100" />
          <div className="mt-4 h-10 max-w-2xl rounded bg-ink-100" />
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
      <p role="alert" className="font-bold text-ink-900">
        Could not load access requests
      </p>
      <p className="mt-2 text-sm text-ink-600">
        {getApiErrorMessage(error, "Try loading this list again.")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-md border border-ink-300 px-3 py-2 text-sm font-bold text-ink-900 hover:bg-ink-50"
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
