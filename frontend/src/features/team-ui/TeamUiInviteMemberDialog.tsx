import { useEffect, useState } from "react";
import { TeamUiApiError } from "./TeamUiApi";
import { useTeamUiAddMemberMutation } from "./TeamUiQueries";

type TeamUiInviteMemberDialogProps = {
  onClose: () => void;
  teamId: string;
};

type TeamUiInviteMethod = "username" | "email";

export default function TeamUiInviteMemberDialog({
  onClose,
  teamId,
}: TeamUiInviteMemberDialogProps) {
  const addMember = useTeamUiAddMemberMutation(teamId);
  const [method, setMethod] = useState<TeamUiInviteMethod>("username");
  const [value, setValue] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanValue = value.trim();
    const error = validateTeamUiInvite(method, cleanValue);

    setValidationError(error);
    addMember.reset();

    if (error) {
      return;
    }

    try {
      await addMember.mutateAsync(
        method === "username"
          ? { username: cleanValue }
          : { email: cleanValue },
      );
      onClose();
    } catch {
      // The mutation keeps the API error so it can be shown in the dialog.
    }
  }

  function changeMethod(nextMethod: TeamUiInviteMethod) {
    setMethod(nextMethod);
    setValue("");
    setValidationError("");
    addMember.reset();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !addMember.isPending) {
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !addMember.isPending) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-describedby="team-ui-invite-description"
        aria-labelledby="team-ui-invite-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 sm:px-8">
          <div>
            <p className="text-xs font-medium tracking-[0.2em] text-orange-700 uppercase">
              Team members
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight text-slate-950"
              id="team-ui-invite-title"
            >
              Invite teammate
            </h2>
            <p
              className="mt-2 text-sm leading-6 text-slate-600"
              id="team-ui-invite-description"
            >
              Add an existing user by username or email address.
            </p>
          </div>

          <button
            aria-label="Close invite teammate dialog"
            className="ml-4 flex size-9 shrink-0 items-center justify-center rounded-md text-2xl text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-orange-500"
            disabled={addMember.isPending}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>

        <form noValidate onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-6 sm:px-8">
            <fieldset>
              <legend className="text-sm font-semibold text-slate-950">
                Find user by
              </legend>
              <div className="mt-2 grid grid-cols-2 rounded-lg border border-slate-300 bg-slate-50 p-1">
                <TeamUiInviteMethodButton
                  active={method === "username"}
                  label="Username"
                  onClick={() => changeMethod("username")}
                />
                <TeamUiInviteMethodButton
                  active={method === "email"}
                  label="Email"
                  onClick={() => changeMethod("email")}
                />
              </div>
            </fieldset>

            <div>
              <label
                className="block text-sm font-semibold text-slate-950"
                htmlFor="team-ui-invite-value"
              >
                {method === "username" ? "Username" : "Email address"}
              </label>
              <input
                aria-describedby={
                  validationError ? "team-ui-invite-error" : undefined
                }
                aria-invalid={Boolean(validationError)}
                autoFocus
                className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 px-4 text-base text-slate-950 outline-none placeholder:text-slate-400 focus:border-orange-500 focus:ring-3 focus:ring-orange-100"
                id="team-ui-invite-value"
                onChange={(event) => {
                  setValue(event.target.value);
                  setValidationError("");
                }}
                placeholder={method === "username" ? "e.g. maya" : "maya@example.com"}
                type={method === "email" ? "email" : "text"}
                value={value}
              />
              {validationError && (
                <p
                  className="mt-2 text-sm text-red-700"
                  id="team-ui-invite-error"
                >
                  {validationError}
                </p>
              )}
            </div>

            {addMember.isError && (
              <p
                aria-live="polite"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {getTeamUiInviteError(addMember.error)}
              </p>
            )}
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-slate-200 px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
            <button
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
              disabled={addMember.isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="min-h-11 rounded-lg bg-orange-500 px-5 text-sm font-bold text-slate-950 outline-none hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:opacity-60"
              disabled={addMember.isPending}
              type="submit"
            >
              {addMember.isPending ? "Adding member…" : "Add member"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

type TeamUiInviteMethodButtonProps = {
  active: boolean;
  label: string;
  onClick: () => void;
};

function TeamUiInviteMethodButton({
  active,
  label,
  onClick,
}: TeamUiInviteMethodButtonProps) {
  return (
    <button
      aria-pressed={active}
      className={`min-h-10 rounded-md px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${active ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-950"}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function validateTeamUiInvite(method: TeamUiInviteMethod, value: string) {
  if (!value) {
    return `Enter a${method === "email" ? "n" : ""} ${method}.`;
  }

  if (method === "email" && !/^\S+@\S+\.\S+$/.test(value)) {
    return "Enter a valid email address.";
  }

  return "";
}

function getTeamUiInviteError(error: Error) {
  if (error instanceof TeamUiApiError && error.status === 404) {
    return "No user was found with those details.";
  }

  if (error instanceof TeamUiApiError && error.status === 409) {
    return "This user is already a member of the team.";
  }

  return error.message || "The member could not be added. Try again.";
}
