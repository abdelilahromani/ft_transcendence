import { useEffect, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { X } from "lucide-react";
import {
  getApiFieldErrors,
  getApiFormError,
} from "../../utils/apiClient";

export type TeamFormValues = {
  name: string;
  description: string;
};

type Props = {
  title: string;
  submitLabel: string;
  pendingLabel?: string;
  initialValues?: TeamFormValues;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: TeamFormValues) => Promise<void>;
};

export default function TeamFormModal({
  title,
  submitLabel,
  pendingLabel = "Saving...",
  initialValues = { name: "", description: "" },
  isSubmitting,
  onClose,
  onSubmit,
}: Props) {
  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [nameError, setNameError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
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
    setFormError("");

    if (!name.trim()) {
      setNameError("Team name is required.");
      return;
    }

    setNameError("");
    setDescriptionError("");

    try {
      await onSubmit({ name: name.trim(), description: description.trim() });
    } catch (requestError) {
      const fieldErrors = getApiFieldErrors(requestError);
      setNameError(fieldErrors.name ?? "");
      setDescriptionError(fieldErrors.description ?? "");
      setFormError(
        getApiFormError(requestError, "Could not save this team.") ?? "",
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
        aria-labelledby="team-form-title"
        className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
          <h2 id="team-form-title" className="text-xl font-bold text-[#19192f]">
            {title}
          </h2>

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
            <label htmlFor="team-name" className="text-sm font-bold text-[#19192f]">
              Team name
            </label>
            <input
              id="team-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError("");
                setFormError("");
              }}
              maxLength={100}
              autoFocus
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "team-name-error" : undefined}
              className={`mt-2 w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-[#19192f] outline-none focus:ring-2 ${
                nameError
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                  : "border-gray-300 focus:border-[#ff6836] focus:ring-[#ff6836]/15"
              }`}
              placeholder="For example, Launch crew"
            />
            {nameError && (
              <p id="team-name-error" role="alert" className="mt-2 text-sm text-red-600">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="team-description"
                className="text-sm font-bold text-[#19192f]"
              >
                Description
              </label>
              <span className="text-xs text-gray-400">
                {description.length}/500
              </span>
            </div>
            <textarea
              id="team-description"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                setDescriptionError("");
                setFormError("");
              }}
              maxLength={500}
              rows={4}
              aria-invalid={Boolean(descriptionError)}
              aria-describedby={
                descriptionError ? "team-description-error" : undefined
              }
              className={`mt-2 w-full resize-none rounded-lg border bg-white px-3 py-2.5 text-sm text-[#19192f] outline-none focus:ring-2 ${
                descriptionError
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                  : "border-gray-300 focus:border-[#ff6836] focus:ring-[#ff6836]/15"
              }`}
              placeholder="What does this team work on?"
            />
            {descriptionError && (
              <p
                id="team-description-error"
                role="alert"
                className="mt-2 text-sm text-red-600"
              >
                {descriptionError}
              </p>
            )}
          </div>

          {formError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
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
              {isSubmitting ? pendingLabel : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
