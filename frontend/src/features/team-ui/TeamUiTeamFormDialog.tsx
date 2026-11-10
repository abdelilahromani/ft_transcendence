import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TeamUiApiError } from "./TeamUiApi";
import { teamUiPaths } from "./TeamUiPaths";
import {
  useTeamUiCreateTeamMutation,
  useTeamUiUpdateTeamMutation,
} from "./TeamUiQueries";
import type { TeamUiTeam } from "./TeamUiTypes";

type TeamUiTeamFormDialogProps = {
  onClose: () => void;
  team?: TeamUiTeam;
};

type TeamUiFormErrors = {
  description?: string;
  name?: string;
};

export default function TeamUiTeamFormDialog({
  onClose,
  team,
}: TeamUiTeamFormDialogProps) {
  const navigate = useNavigate();
  const createTeam = useTeamUiCreateTeamMutation();
  const updateTeam = useTeamUiUpdateTeamMutation(team?.id ?? "");
  const [name, setName] = useState(team?.name ?? "");
  const [description, setDescription] = useState(team?.description ?? "");
  const [formErrors, setFormErrors] = useState<TeamUiFormErrors>({});
  const isEditing = Boolean(team);
  const isPending = createTeam.isPending || updateTeam.isPending;
  const mutationError = isEditing ? updateTeam.error : createTeam.error;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = name.trim();
    const cleanDescription = description.trim();
    const errors = validateTeamUiForm(cleanName, cleanDescription);

    setFormErrors(errors);
    createTeam.reset();
    updateTeam.reset();

    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      if (team) {
        await updateTeam.mutateAsync({
          name: cleanName,
          description: cleanDescription || null,
        });
        onClose();
        return;
      }

      const createdTeam = await createTeam.mutateAsync({
        name: cleanName,
        ...(cleanDescription ? { description: cleanDescription } : {}),
      });

      onClose();
      navigate(teamUiPaths.overview(createdTeam.id));
    } catch {
      // The mutation keeps the API error so the form can show it below.
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isPending) {
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-describedby="team-ui-form-description"
        aria-labelledby="team-ui-form-title"
        aria-modal="true"
        className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-6 py-5 sm:px-8">
          <div>
            <p className="text-xs font-medium tracking-[0.2em] text-orange-700 uppercase">
              {isEditing ? "Team settings" : "New workspace team"}
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight text-slate-950"
              id="team-ui-form-title"
            >
              {isEditing ? "Edit team" : "Create a team"}
            </h2>
            <p
              className="mt-2 text-sm leading-6 text-slate-600"
              id="team-ui-form-description"
            >
              {isEditing
                ? "Update the team name or description."
                : "Give the team a clear name and a short description."}
            </p>
          </div>

          <button
            aria-label={`Close ${isEditing ? "edit" : "create"} team dialog`}
            className="ml-4 flex size-9 shrink-0 items-center justify-center rounded-md text-2xl text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-orange-500"
            disabled={isPending}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>

        <form noValidate onSubmit={handleSubmit}>
          <div className="space-y-6 px-6 py-6 sm:px-8">
            <div>
              <label
                className="block text-sm font-semibold text-slate-950"
                htmlFor="team-ui-name"
              >
                Team name
              </label>
              <input
                aria-describedby={
                  formErrors.name ? "team-ui-name-error" : undefined
                }
                aria-invalid={Boolean(formErrors.name)}
                autoFocus
                className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none placeholder:text-slate-400 focus:border-orange-500 focus:ring-3 focus:ring-orange-100"
                id="team-ui-name"
                maxLength={100}
                onChange={(event) => {
                  setName(event.target.value);
                  setFormErrors((current) => ({ ...current, name: undefined }));
                }}
                placeholder="e.g. Launch crew"
                value={name}
              />
              {formErrors.name && (
                <p
                  className="mt-2 text-sm text-red-700"
                  id="team-ui-name-error"
                >
                  {formErrors.name}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-4">
                <label
                  className="block text-sm font-semibold text-slate-950"
                  htmlFor="team-ui-description"
                >
                  What is this team for?
                </label>
                <span className="font-mono text-xs text-slate-500">
                  {description.length}/500
                </span>
              </div>
              <textarea
                aria-describedby={
                  formErrors.description
                    ? "team-ui-description-error"
                    : undefined
                }
                aria-invalid={Boolean(formErrors.description)}
                className="mt-2 min-h-32 w-full resize-y rounded-lg border border-slate-300 bg-white px-4 py-3 text-base leading-6 text-slate-950 outline-none placeholder:text-slate-400 focus:border-orange-500 focus:ring-3 focus:ring-orange-100"
                id="team-ui-description"
                maxLength={500}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setFormErrors((current) => ({
                    ...current,
                    description: undefined,
                  }));
                }}
                placeholder="Describe what the team works on."
                value={description}
              />
              {formErrors.description && (
                <p
                  className="mt-2 text-sm text-red-700"
                  id="team-ui-description-error"
                >
                  {formErrors.description}
                </p>
              )}
            </div>

            {!isEditing && (
              <p className="border-l-2 border-orange-400 pl-4 text-sm leading-6 text-slate-600">
                You will become the team OWNER and can invite members after the
                team is created.
              </p>
            )}

            {mutationError && (
              <p
                aria-live="polite"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {getTeamUiFormError(mutationError, isEditing)}
              </p>
            )}
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-slate-200 px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
            <button
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
              disabled={isPending}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="min-h-11 rounded-lg bg-orange-500 px-5 text-sm font-bold text-slate-950 outline-none hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isPending}
              type="submit"
            >
              {isPending
                ? isEditing
                  ? "Saving changes…"
                  : "Creating team…"
                : isEditing
                  ? "Save changes"
                  : "Create team"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function validateTeamUiForm(name: string, description: string) {
  const errors: TeamUiFormErrors = {};

  if (!name) {
    errors.name = "Enter a team name.";
  } else if (name.length > 100) {
    errors.name = "Team name must be 100 characters or fewer.";
  }

  if (description.length > 500) {
    errors.description = "Description must be 500 characters or fewer.";
  }

  return errors;
}

function getTeamUiFormError(error: Error, isEditing: boolean) {
  if (error instanceof TeamUiApiError && error.status === 401) {
    return "Your session has expired. Sign in again and retry.";
  }

  return (
    error.message ||
    `The team could not be ${isEditing ? "updated" : "created"}. Try again.`
  );
}
