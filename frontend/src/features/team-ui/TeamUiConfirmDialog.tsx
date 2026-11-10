import { useEffect } from "react";

type TeamUiConfirmDialogProps = {
  confirmLabel: string;
  description: string;
  error: Error | null;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
};

export default function TeamUiConfirmDialog({
  confirmLabel,
  description,
  error,
  isPending,
  onClose,
  onConfirm,
  title,
}: TeamUiConfirmDialogProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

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
        aria-describedby="team-ui-confirm-description"
        aria-labelledby="team-ui-confirm-title"
        aria-modal="true"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl"
        role="alertdialog"
      >
        <div className="px-6 py-6 sm:px-8">
          <p className="font-mono text-xs tracking-[0.16em] text-red-700 uppercase">
            Please confirm
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight text-slate-950"
            id="team-ui-confirm-title"
          >
            {title}
          </h2>
          <p
            className="mt-3 text-sm leading-6 text-slate-600"
            id="team-ui-confirm-description"
          >
            {description}
          </p>

          {error && (
            <p
              aria-live="polite"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error.message || "The action could not be completed. Try again."}
            </p>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-3 border-t border-slate-200 px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
          <button
            autoFocus
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-950 outline-none hover:border-slate-400 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            disabled={isPending}
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="min-h-11 rounded-lg bg-red-700 px-5 text-sm font-bold text-white outline-none hover:bg-red-600 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-60"
            disabled={isPending}
            onClick={onConfirm}
            type="button"
          >
            {isPending ? "Working…" : confirmLabel}
          </button>
        </footer>
      </section>
    </div>
  );
}
