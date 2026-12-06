import Dialog from "../Dialog";
import { X } from "lucide-react";

type Props = {
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel?: string;
  tone?: "danger" | "primary";
  isPending: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
};

export default function ConfirmModal({
  title,
  description,
  confirmLabel,
  pendingLabel = "Working...",
  tone = "danger",
  isPending,
  error,
  onClose,
  onConfirm,
}: Props) {
  return (
    <Dialog
      titleId="confirm-title"
      role="alertdialog"
      descriptionId="confirm-description"
      busy={isPending}
      onClose={onClose}
      dismissOnBackdrop
      className="max-w-md rounded-2xl border border-ink-200 backdrop:bg-ink-900/45"
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <h2 id="confirm-title" className="text-xl font-bold text-ink-900">
            {title}
          </h2>
          <p id="confirm-description" className="mt-2 text-sm text-ink-600">
            {description}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isPending}
          aria-label="Close"
          className="cursor-pointer rounded-lg p-2 text-ink-600 hover:bg-ink-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X size={18} />
        </button>
      </div>

      {error && (
        <p role="alert" className="mx-6 mt-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 flex justify-end gap-3 border-t border-ink-200 px-6 py-5">
        <button
          type="button"
          onClick={onClose}
          disabled={isPending}
          className="cursor-pointer rounded-lg border border-ink-300 bg-white px-4 py-2.5 text-sm font-bold text-ink-900 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending}
          className={`cursor-pointer rounded-lg px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60 ${
            tone === "danger"
              ? "bg-red-600 text-white hover:bg-red-700"
              : "bg-brand-500 text-ink-900 hover:bg-brand-600"
          }`}
        >
          {isPending ? pendingLabel : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
