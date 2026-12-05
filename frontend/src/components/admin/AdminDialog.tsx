import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef } from "react";

function wrapTabFocus(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;

  const controls = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      "button, input, textarea, select, a[href], [tabindex]",
    ),
  ).filter((control) =>
    control.tabIndex >= 0 &&
    !control.matches(":disabled") &&
    control.getClientRects().length > 0,
  );
  const first = controls[0];
  const last = controls.at(-1);
  const active = document.activeElement;
  const atInitialFocus = active?.hasAttribute("data-dialog-initial-focus");

  if (!first || !last) {
    event.preventDefault();
  } else if (event.shiftKey ? active === first || atInitialFocus : active === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

export default function AdminDialog({
  titleId,
  descriptionId,
  busy,
  onClose,
  className,
  children,
}: {
  titleId: string;
  descriptionId: string;
  busy: boolean;
  onClose: () => void;
  className: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("[data-dialog-initial-focus]")?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={wrapTabFocus}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-xl bg-white shadow-xl backdrop:bg-black/50 ${className}`}
    >
      {children}
    </dialog>
  );
}
