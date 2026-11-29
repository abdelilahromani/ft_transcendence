import { type FormEvent, useEffect, useState } from "react";
import {
  CircleCheck,
  CircleX,
  Clock3,
  ShieldCheck,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCancelMyAdminAccessRequest,
  useCreateAdminAccessRequest,
  useMyAdminAccessRequest,
} from "../../hooks/useAdminAccessRequests";
import type {
  AdminAccessRequest,
  AdminAccessRequestStatus,
} from "../../types/adminAccessRequest";
import {
  getApiFieldError,
  getApiFormError,
} from "../../utils/apiClient";
import { authKeys, type AuthUser } from "../../utils/authApi";
import { getGlobalPermissions } from "../../utils/globalPermissions";

const statusStyles: Record<AdminAccessRequestStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
  CANCELLED: "border-gray-200 bg-gray-50 text-[#55556e]",
};

const statusLabels: Record<AdminAccessRequestStatus, string> = {
  PENDING: "Awaiting review",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  CANCELLED: "Cancelled",
};

export function AdminAccessSection({ user }: { user: AuthUser }) {
  const permissions = getGlobalPermissions(user.globalRole);

  if (permissions.canAccessAdminConsole) {
    return <ActiveAdminAccess systemAdmin />;
  }

  if (user.globalRole === "ADMIN") {
    return <ActiveAdminAccess />;
  }

  if (!permissions.canRequestAdminAccess) {
    return null;
  }

  return <UserAdminAccess />;
}

function ActiveAdminAccess({ systemAdmin = false }: { systemAdmin?: boolean }) {
  return (
    <section
      aria-labelledby="admin-access-title"
      className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white"
    >
      <div className="flex flex-col gap-4 border-l-4 border-emerald-500 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <ShieldCheck size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="admin-access-title" className="font-bold text-[#1a1a2e]">
              Admin access
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[#5a5a72]">
              {systemAdmin
                ? "Your account has System Admin permissions, including the Admin Console and platform-user management."
                : "Your approved Admin account can create and administer its own teams. Platform administration remains restricted to the System Admin."}
            </p>
          </div>
        </div>
        <span className="w-fit rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
          Active
        </span>
      </div>
    </section>
  );
}

function UserAdminAccess() {
  const queryClient = useQueryClient();
  const requestQuery = useMyAdminAccessRequest();
  const createRequest = useCreateAdminAccessRequest();
  const cancelRequest = useCancelMyAdminAccessRequest();
  const [reason, setReason] = useState("");
  const request = requestQuery.data;

  useEffect(() => {
    if (request?.status === "APPROVED") {
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser });
    }
  }, [queryClient, request?.status]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    cancelRequest.reset();
    createRequest.mutate(
      { reason: reason.trim() },
      { onSuccess: () => setReason("") },
    );
  }

  function handleCancel() {
    createRequest.reset();
    cancelRequest.mutate();
  }

  return (
    <section
      aria-labelledby="admin-access-title"
      className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white"
    >
      <header className="flex flex-col gap-3 border-b border-gray-200 px-5 py-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fff2ed] text-[#c2410c]">
            <ShieldCheck size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id="admin-access-title" className="font-bold text-[#1a1a2e]">
              Admin access
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[#5a5a72]">
              Request permission to create and administer your own teams.
              Platform-user management remains restricted to the System Admin.
            </p>
          </div>
        </div>
        {request && <RequestStatusBadge status={request.status} />}
      </header>

      {requestQuery.isPending ? (
        <div className="animate-pulse px-5 py-6" aria-label="Loading Admin access status">
          <div className="h-4 w-48 rounded bg-gray-100" />
          <div className="mt-3 h-20 rounded-lg bg-gray-100" />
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
            className="mt-3 rounded-md border border-[#cfd3da] bg-white px-3 py-2 text-sm font-bold text-[#1a1a2e] hover:bg-gray-50"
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
          onCancel={handleCancel}
        />
      ) : request?.status === "APPROVED" ? (
        <ReviewedRequest request={request} />
      ) : (
        <div className="grid gap-6 px-5 py-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(320px,1.15fr)]">
          <div>
            {request ? (
              <ReviewedRequest request={request} compact />
            ) : (
              <div>
                <p className="text-sm font-bold text-[#1a1a2e]">
                  No request submitted
                </p>
                <p className="mt-2 text-sm leading-6 text-[#5a5a72]">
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
          <p className="text-sm font-bold text-[#1a1a2e]">
            Waiting for a System Admin
          </p>
          <p className="mt-1 text-sm leading-6 text-[#5a5a72]">
            Submitted {formatRequestDate(request.createdAt)}. Your current
            permissions stay unchanged while this request is pending.
          </p>
          <blockquote className="mt-4 rounded-lg bg-[#f7f8fa] px-4 py-3 text-sm leading-6 text-[#3f3f57]">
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
            className="mt-4 rounded-md border border-[#cfd3da] bg-white px-3 py-2 text-sm font-bold text-[#1a1a2e] hover:bg-gray-50 disabled:opacity-50"
          >
            {isCancelling ? "Cancelling..." : "Cancel request"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ReviewedRequest({
  request,
  compact = false,
}: {
  request: AdminAccessRequest;
  compact?: boolean;
}) {
  const approved = request.status === "APPROVED";
  const Icon = approved ? CircleCheck : CircleX;

  return (
    <div className={compact ? "" : "border-l-4 border-emerald-500 px-5 py-6"}>
      <div className="flex items-start gap-3">
        <Icon
          className={`mt-0.5 shrink-0 ${approved ? "text-emerald-600" : "text-[#77778c]"}`}
          size={18}
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-bold text-[#1a1a2e]">
            {approved
              ? "Admin access approved"
              : request.status === "REJECTED"
                ? "Previous request was not approved"
                : "Previous request was cancelled"}
          </p>
          <p className="mt-1 text-sm leading-6 text-[#5a5a72]">
            {approved
              ? "Your account permissions are being refreshed."
              : "You can send a new request with updated context."}
          </p>
          {request.reviewNote && (
            <p className="mt-3 rounded-lg bg-[#f7f8fa] px-3 py-2 text-sm text-[#3f3f57]">
              Review note: {request.reviewNote}
            </p>
          )}
        </div>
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
        <label htmlFor="admin-access-reason" className="text-[13px] font-bold text-[#1a1a2e]">
          Reason for access
        </label>
        <span className="font-mono text-[11px] text-[#77778c]">
          {reason.length}/1000
        </span>
      </div>
      <textarea
        id="admin-access-reason"
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        rows={4}
        maxLength={1000}
        required
        aria-invalid={Boolean(fieldError)}
        aria-describedby={fieldError ? "admin-access-reason-error" : undefined}
        placeholder="Describe what you need to manage and why."
        className={`mt-2 w-full resize-y rounded-lg border bg-white px-3 py-2.5 text-sm leading-6 text-[#1a1a2e] focus:outline-none ${
          fieldError
            ? "border-red-500 focus:border-red-500"
            : "border-[#cfd3da] focus:border-[#c2410c]"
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
        className="mt-3 h-9 rounded-md bg-[#FF6B35] px-4 text-sm font-bold text-[#1a1a2e] hover:bg-[#E85A2A] disabled:opacity-50"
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
