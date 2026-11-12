import { useEffect } from "react";
import type { MouseEvent } from "react";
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
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPending) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isPending, onClose]);

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !isPending) {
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
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-description"
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h2 id="confirm-title" className="text-xl font-bold text-[#19192f]">
              {title}
            </h2>
            <p id="confirm-description" className="mt-2 text-sm text-[#55556e]">
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close"
            className="cursor-pointer rounded-lg p-2 text-[#55556e] hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <p role="alert" className="mx-6 mt-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3 border-t border-gray-200 px-6 py-5">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-[#19192f] hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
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
                : "bg-[#ff6836] text-[#19192f] hover:bg-[#f45a27]"
            }`}
          >
            {isPending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
