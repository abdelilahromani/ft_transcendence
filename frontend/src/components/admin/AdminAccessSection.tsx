import { type FormEvent, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleX,
  Clock3,
  ShieldCheck,
} from "lucide-react";
import {
  adminAccessRequestKeys,
  synchronizeAdminAccessRequestCaches,
  useCancelMyAdminAccessRequest,
  useCreateAdminAccessRequest,
  useMyAdminAccessRequest,
} from "../../hooks/useAdminAccessRequests";
import { adminAccessVerificationKeys } from "../../queryKeys/adminAccessRequestQueryKeys";
import type {
  AdminAccessRequest,
  AdminAccessRequestStatus,
} from "../../types/adminAccessRequest";
import {
  getApiFieldError,
  getApiFormError,
  shouldVerifyMutationResult,
} from "../../utils/apiClient";
import { getMyAdminAccessRequest } from "../../utils/adminAccessRequestApi";
import type { AuthUser } from "../../utils/authApi";
import { getGlobalPermissions } from "../../utils/globalPermissions";

const statusStyles: Record<AdminAccessRequestStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-ink-200 bg-ink-50 text-ink-600",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
  CANCELLED: "border-ink-200 bg-ink-50 text-ink-600",
};

const statusLabels: Record<AdminAccessRequestStatus, string> = {
  PENDING: "Awaiting review",
  APPROVED: "Previously approved",
  REJECTED: "Not approved",
  CANCELLED: "Cancelled",
};

type RequestStatusSnapshot = {
  id?: AdminAccessRequest["id"];
  status?: AdminAccessRequestStatus;
};

export function AdminAccessSection({ user }: { user: AuthUser }) {
  const permissions = getGlobalPermissions(user.globalRole);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [completedActions, setCompletedActions] = useState(0);
  useLayoutEffect(() => {
    const heading = headingRef.current;
    if (completedActions && heading && heading.ownerDocument.activeElement === heading.ownerDocument.body) {
      heading.focus();
    }
  }, [completedActions]);

  if (permissions.canAccessAdminConsole) {
    return <ActiveAdminAccess headingRef={headingRef} systemAdmin />;
  }

  if (user.globalRole === "ADMIN") {
    return <ActiveAdminAccess headingRef={headingRef} />;
  }

  if (!permissions.canRequestAdminAccess) {
    return null;
  }

  return (
    <UserAdminAccess
      userId={user.id}
      headingRef={headingRef}
      onActionCompleted={() => setCompletedActions((count) => count + 1)}
    />
  );
}

function ActiveAdminAccess({
  headingRef,
  systemAdmin = false,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  systemAdmin?: boolean;
}) {
  const { data: request } = useMyAdminAccessRequest(!systemAdmin);
  const reviewNote = request?.status === "APPROVED" ? request.reviewNote : null;

  return (
    <section
      aria-labelledby="admin-access-title"
      className="mt-6 overflow-hidden rounded-xl border border-ink-200 bg-white"
    >
      <div className="flex flex-col gap-4 border-l-4 border-emerald-500 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <ShieldCheck size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 ref={headingRef} id="admin-access-title" tabIndex={-1} className="font-bold text-ink-900">
              Admin access
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-600">
              {systemAdmin
                ? "Your account has System Admin permissions, including the Admin Console and platform-user management."
                : "Your approved Admin account can create and administer its own teams. Platform administration remains restricted to the System Admin."}
            </p>
            {reviewNote && (
              <p className="mt-3 wrap-anywhere rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-700">
                Review note: {reviewNote}
              </p>
            )}
          </div>
        </div>
        <span className="w-fit shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
          Active
        </span>
      </div>
    </section>
  );
}

function UserAdminAccess({
  userId,
  headingRef,
  onActionCompleted,
}: {
  userId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onActionCompleted: () => void;
}) {
  const queryClient = useQueryClient();
  const requestQuery = useMyAdminAccessRequest();
  const createRequest = useCreateAdminAccessRequest();
  const cancelRequest = useCancelMyAdminAccessRequest();
  const [reason, setReason] = useState("");
  const request = requestQuery.data;
  const verificationKey = adminAccessVerificationKeys.mine(userId);
  const { data: unverifiedRequest } = useQuery<RequestStatusSnapshot | null>({
    queryKey: verificationKey,
    queryFn: skipToken,
  });
  const needsStatusCheck = Boolean(unverifiedRequest);
  const statusCheck = useMutation({
    networkMode: "always",
    mutationFn: getMyAdminAccessRequest,
    onSuccess: async (latest) => {
      const previous = queryClient.getQueryData<RequestStatusSnapshot>(
        verificationKey,
      );
      if (latest && latest.id !== previous?.id) setReason("");
      if (latest?.id !== previous?.id || latest?.status !== previous?.status) {
        createRequest.reset();
        cancelRequest.reset();
      }

      if (latest) {
        await synchronizeAdminAccessRequestCaches(queryClient, latest);
      } else {
        queryClient.setQueryData(adminAccessRequestKeys.mine(), null);
      }
      queryClient.setQueryData(verificationKey, null);
      onActionCompleted();
    },
  });

  function verifyAfterFailure(error: unknown) {
    if (!shouldVerifyMutationResult(error)) return;
    queryClient.setQueryData(verificationKey, {
      id: request?.id,
      status: request?.status,
    });
    statusCheck.mutate();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createRequest.isPending || needsStatusCheck) return;

    cancelRequest.reset();
    try {
      await createRequest.mutateAsync({ reason: reason.trim() });
      setReason("");
      onActionCompleted();
    } catch (error) {
      verifyAfterFailure(error);
    }
  }

  async function handleCancel(requestId: AdminAccessRequest["id"]) {
    if (cancelRequest.isPending || needsStatusCheck) return;

    createRequest.reset();
    try {
      await cancelRequest.mutateAsync(requestId);
      onActionCompleted();
    } catch (error) {
      verifyAfterFailure(error);
    }
  }

  return (
    <section
      aria-labelledby="admin-access-title"
      className="mt-6 overflow-hidden rounded-xl border border-ink-200 bg-white"
    >
      <header className="flex flex-col gap-3 border-b border-ink-200 px-5 py-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <ShieldCheck size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 ref={headingRef} id="admin-access-title" tabIndex={-1} className="font-bold text-ink-900">
              Admin access
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-600">
              Request permission to create and administer your own teams.
              Platform-user management remains restricted to the System Admin.
            </p>
          </div>
        </div>
        {request && !needsStatusCheck && <RequestStatusBadge status={request.status} />}
      </header>

      {needsStatusCheck ? (
        <div className="px-5 py-6">
          {statusCheck.isPending ? (
            <p role="status" className="text-sm text-ink-600">Checking request status…</p>
          ) : (
            <>
              <p role="alert" className="text-sm text-red-600">
                Could not verify your Admin access request. Check its status to continue.
              </p>
              <button
                type="button"
                onClick={() => statusCheck.mutate()}
                className="mt-3 rounded-md border border-ink-300 bg-white px-3 py-2 text-sm font-bold text-ink-900 hover:bg-ink-50"
              >
                Check status
              </button>
            </>
          )}
        </div>
      ) : requestQuery.isPending ? (
        <div className="animate-pulse px-5 py-6" aria-label="Loading Admin access status">
          <div className="h-4 w-48 rounded bg-ink-100" />
          <div className="mt-3 h-20 rounded-lg bg-ink-100" />
        </div>
      ) : requestQuery.isError ? (
        <div className="px-5 py-6">
          <p role="alert" className="text-sm text-red-600">
            {getApiFormError(
              requestQuery.error,
              "Could not load your Admin access status.",
            )}
          </p>
          <button
            type="button"
            onClick={() => void requestQuery.refetch()}
            className="mt-3 rounded-md border border-ink-300 bg-white px-3 py-2 text-sm font-bold text-ink-900 hover:bg-ink-50"
          >
            Try again
          </button>
        </div>
      ) : request?.status === "PENDING" ? (
        <PendingRequest
          request={request}
          isCancelling={cancelRequest.isPending}
          error={
            cancelRequest.isError
              ? getApiFormError(
                  cancelRequest.error,
                  "Could not cancel this request.",
                )
              : undefined
          }
          onCancel={() => handleCancel(request.id)}
        />
      ) : (
        <div className="grid gap-6 px-5 py-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(320px,1.15fr)]">
          <div>
            {request ? (
              <ReviewedRequest request={request} />
            ) : (
              <div>
                <p className="text-sm font-bold text-ink-900">
                  No request submitted
                </p>
                <p className="mt-2 text-sm leading-6 text-ink-600">
                  Explain why you need platform administration access. A System
                  Admin must review your request before any permission changes.
                </p>
              </div>
            )}
          </div>

          <AdminAccessRequestForm
            reason={reason}
            isPending={createRequest.isPending}
            fieldError={getApiFieldError(createRequest.error, "reason")}
            formError={
              createRequest.isError
                ? getApiFormError(
                    createRequest.error,
                    "Could not send your Admin access request.",
                  )
                : undefined
            }
            onReasonChange={(value) => {
              setReason(value);
              createRequest.reset();
            }}
            onSubmit={handleSubmit}
          />
        </div>
      )}
    </section>
  );
}

function RequestStatusBadge({ status }: { status: AdminAccessRequestStatus }) {
  return (
    <span
      className={`w-fit rounded-full border px-3 py-1 text-xs font-bold ${statusStyles[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}

function PendingRequest({
  request,
  isCancelling,
  error,
  onCancel,
}: {
  request: AdminAccessRequest;
  isCancelling: boolean;
  error?: string;
  onCancel: () => void;
}) {
  return (
    <div className="border-l-4 border-amber-400 px-5 py-6">
      <div className="flex items-start gap-3">
        <Clock3 className="mt-0.5 shrink-0 text-amber-600" size={18} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink-900">
            Waiting for a System Admin
          </p>
          <p className="mt-1 text-sm leading-6 text-ink-600">
            Submitted {formatRequestDate(request.createdAt)}. Your current
            permissions stay unchanged while this request is pending.
          </p>
          <blockquote className="mt-4 wrap-anywhere rounded-lg bg-ink-50 px-4 py-3 text-sm leading-6 text-ink-700">
            {request.reason}
          </blockquote>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={isCancelling}
            onClick={onCancel}
            className="mt-4 rounded-md border border-ink-300 bg-white px-3 py-2 text-sm font-bold text-ink-900 hover:bg-ink-50 disabled:opacity-50"
          >
            {isCancelling ? "Cancelling..." : "Cancel request"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ReviewedRequest({ request }: { request: AdminAccessRequest }) {
  return (
    <div className="flex items-start gap-3">
      <CircleX
        className="mt-0.5 shrink-0 text-ink-500"
        size={18}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink-900">
          {request.status === "APPROVED"
            ? "Admin access removed"
            : request.status === "REJECTED"
              ? "Previous request was not approved"
              : "Previous request was cancelled"}
        </p>
        <p className="mt-1 text-sm leading-6 text-ink-600">
          You can send a new request with updated context.
        </p>
        {request.reviewNote && (
          <p className="mt-3 wrap-anywhere rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-700">
            Review note: {request.reviewNote}
          </p>
        )}
      </div>
    </div>
  );
}

function AdminAccessRequestForm({
  reason,
  isPending,
  fieldError,
  formError,
  onReasonChange,
  onSubmit,
}: {
  reason: string;
  isPending: boolean;
  fieldError?: string;
  formError?: string;
  onReasonChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const trimmedReason = reason.trim();

  return (
    <form onSubmit={onSubmit}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor="admin-access-reason" className="text-[13px] font-bold text-ink-900">
          Reason for access
        </label>
        <span className="font-mono text-[11px] text-ink-500">
          {reason.length}/1000
        </span>
      </div>
      <textarea
        id="admin-access-reason"
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        disabled={isPending}
        rows={4}
        maxLength={1000}
        required
        aria-invalid={Boolean(fieldError)}
        aria-describedby={fieldError ? "admin-access-reason-error" : undefined}
        placeholder="Describe what you need to manage and why."
        className={`mt-2 w-full resize-y rounded-lg border bg-white px-3 py-2.5 text-sm leading-6 text-ink-900 focus:outline-none ${
          fieldError
            ? "border-red-500 focus:border-red-500"
            : "border-ink-300 focus:border-brand-700"
        }`}
      />
      {fieldError && (
        <p id="admin-access-reason-error" role="alert" className="mt-1 text-sm text-red-600">
          {fieldError}
        </p>
      )}
      {formError && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {formError}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending || trimmedReason.length === 0}
        className="mt-3 h-9 rounded-md bg-brand-500 px-4 text-sm font-bold text-ink-900 hover:bg-brand-600 disabled:opacity-50"
      >
        {isPending ? "Sending request..." : "Request Admin access"}
      </button>
    </form>
  );
}

function formatRequestDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
