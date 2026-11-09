import { useEffect, useState } from "react";
import { TeamUiApiError } from "./TeamUiApi";
import {
  useTeamUiMembersQuery,
  useTeamUiTransferOwnershipMutation,
} from "./TeamUiQueries";

type TeamUiTransferOwnerDialogProps = {
  onClose: () => void;
  teamId: string;
};

export default function TeamUiTransferOwnerDialog({
  onClose,
  teamId,
}: TeamUiTransferOwnerDialogProps) {
  const membersQuery = useTeamUiMembersQuery(teamId);
  const transferOwnership = useTeamUiTransferOwnershipMutation(teamId);
  const [selectedUserId, setSelectedUserId] = useState("");
  const candidates =
    membersQuery.data?.filter((member) => member.role !== "OWNER") ?? [];

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    transferOwnership.reset();

    if (!selectedUserId) {
      return;
    }

    try {
      await transferOwnership.mutateAsync({ userId: selectedUserId });
      onClose();
    } catch {
      // The mutation keeps the API error so it can be shown in the dialog.
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !transferOwnership.isPending) {
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !transferOwnership.isPending
        ) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-describedby="team-ui-transfer-description"
        aria-labelledby="team-ui-transfer-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 sm:px-8">
          <div>
            <p className="font-mono text-xs tracking-[0.16em] text-orange-700 uppercase">
              Team ownership
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight text-slate-950"
              id="team-ui-transfer-title"
            >
              Transfer ownership
            </h2>
            <p
              className="mt-2 text-sm leading-6 text-slate-600"
              id="team-ui-transfer-description"
            >
              Choose the member who will become the new OWNER.
            </p>
          </div>
          <button
            aria-label="Close transfer ownership dialog"
            className="ml-4 flex size-9 shrink-0 items-center justify-center rounded-md text-2xl text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-orange-500"
            disabled={transferOwnership.isPending}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-6 sm:px-8">
            {membersQuery.isPending && (
              <p className="text-sm text-slate-600">Loading members…</p>
            )}

            {membersQuery.isError && (
              <p className="text-sm text-red-700">
                {membersQuery.error.message || "Members could not be loaded."}
              </p>
            )}

            {membersQuery.isSuccess && candidates.length === 0 && (
              <p className="text-sm leading-6 text-slate-600">
                Add another member before transferring ownership.
              </p>
            )}

            {candidates.length > 0 && (
              <div>
                <label
                  className="block text-sm font-semibold text-slate-950"
                  htmlFor="team-ui-new-owner"
                >
                  New owner
                </label>
                <select
                  autoFocus
                  className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-950 outline-none focus:border-orange-500 focus:ring-3 focus:ring-orange-100"
                  id="team-ui-new-owner"
                  onChange={(event) => setSelectedUserId(event.target.value)}
                  value={selectedUserId}
                >
                  <option value="">Select a member</option>
                  {candidates.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.username} · {member.role}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <p className="border-l-2 border-orange-400 pl-4 text-sm leading-6 text-slate-600">
              After the transfer, your role will change to MANAGER. This action
              can only be reversed by the new owner.
            </p>

            {transferOwnership.isError && (
              <p
                aria-live="polite"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {getTeamUiTransferError(transferOwnership.error)}
              </p>
            )}
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-slate-200 px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
            <button
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
              disabled={transferOwnership.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="min-h-11 rounded-lg bg-orange-500 px-5 text-sm font-bold text-slate-950 outline-none hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!selectedUserId || transferOwnership.isPending}
              type="submit"
            >
              {transferOwnership.isPending
                ? "Transferring…"
                : "Transfer ownership"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function getTeamUiTransferError(error: Error) {
  if (error instanceof TeamUiApiError && error.status === 409) {
    return error.message || "This member cannot become the team owner.";
  }

  return error.message || "Ownership could not be transferred. Try again.";
}
