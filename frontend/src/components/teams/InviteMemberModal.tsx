import { useEffect, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { X } from "lucide-react";
import type { AddTeamMemberInput } from "../../types/team";

type InviteMethod = "email" | "username";

type Props = {
  isSubmitting: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (data: AddTeamMemberInput) => Promise<void>;
};

export default function InviteMemberModal({
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: Props) {
  const [method, setMethod] = useState<InviteMethod>("email");
  const [value, setValue] = useState("");
  const [fieldError, setFieldError] = useState("");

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
    const cleanValue = value.trim();

    if (!cleanValue) {
      setFieldError(`Enter a${method === "email" ? "n" : ""} ${method}.`);
      return;
    }

    if (method === "email" && !cleanValue.includes("@")) {
      setFieldError("Enter a valid email address.");
      return;
    }

    setFieldError("");

    try {
      await onSubmit(
        method === "email"
          ? { email: cleanValue }
          : { username: cleanValue },
      );
    } catch {
      // The request error is shown inside the modal.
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
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
          <div>
            <h2 id="invite-member-title" className="text-xl font-bold text-[#19192f]">
              Add a team member
            </h2>
            <p className="mt-1 text-sm text-[#55556e]">
              The user must already have a TeamRoom account.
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
          <div>
            <label htmlFor="invite-method" className="text-sm font-bold text-[#19192f]">
              Find user by
            </label>
            <select
              id="invite-method"
              value={method}
              onChange={(event) => {
                setMethod(event.target.value as InviteMethod);
                setValue("");
                setFieldError("");
              }}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-[#19192f] outline-none focus:border-[#ff6836] focus:ring-2 focus:ring-[#ff6836]/15"
            >
              <option value="email">Email</option>
              <option value="username">Username</option>
            </select>
          </div>

          <div>
            <label htmlFor="invite-value" className="text-sm font-bold text-[#19192f]">
              {method === "email" ? "Email address" : "Username"}
            </label>
            <input
              id="invite-value"
              type={method === "email" ? "email" : "text"}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setFieldError("");
              }}
              autoFocus
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-[#19192f] outline-none focus:border-[#ff6836] focus:ring-2 focus:ring-[#ff6836]/15"
              placeholder={method === "email" ? "name@example.com" : "username"}
            />
            {fieldError && (
              <p className="mt-2 text-sm text-red-600">{fieldError}</p>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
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
              {isSubmitting ? "Adding..." : "Add member"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
