import { useEffect, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { X } from "lucide-react";
import type { SendTeamInvitationInput } from "../../types/teamInvitation";
import type { PublicUser } from "../../utils/usersApi";
import {
  getApiFieldError,
  getApiFormError,
} from "../../utils/apiClient";
import PlatformUserSelector from "./PlatformUserSelector";

type Props = {
  excludedUserIds: readonly string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (data: SendTeamInvitationInput) => Promise<void>;
};

export default function InviteMemberModal({
  excludedUserIds,
  isSubmitting,
  onClose,
  onSubmit,
}: Props) {
  const [selectedUser, setSelectedUser] = useState<PublicUser | null>(null);
  const [fieldError, setFieldError] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isSubmitting, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedUser) {
      setFieldError("Select a TeamRoom user to invite.");
      setFormError("");
      return;
    }

    setFieldError("");
    setFormError("");

    try {
      await onSubmit({ inviteeId: selectedUser.id });
    } catch (requestError) {
      setFieldError(getApiFieldError(requestError, "inviteeId") ?? "");
      setFormError(
        getApiFormError(requestError, "Could not send this invitation.") ?? "",
      );
    }
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !isSubmitting) {
      onClose();
    }
  }

  return (
    <div
      role="presentation"
      onMouseDown={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#19192f]/45 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-member-title"
        className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-5 border-b border-gray-200 px-6 py-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#c54c25]">
              Invitation
            </p>
            <h2
              id="invite-member-title"
              className="mt-1 text-xl font-bold text-[#19192f]"
            >
              Invite a team member
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-[#55556e]">
              Choose an existing TeamRoom user. They join only after
              accepting.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
            className="cursor-pointer rounded-lg p-2 text-[#55556e] hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <PlatformUserSelector
            value={selectedUser}
            excludedUserIds={excludedUserIds}
            disabled={isSubmitting}
            error={fieldError}
            onChange={(user) => {
              setSelectedUser(user);
              setFieldError("");
              setFormError("");
            }}
          />

          {formError && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-gray-200 pt-5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="cursor-pointer rounded-lg bg-[#ff6836] px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-[#f45a27] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Sending..." : "Send invitation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
