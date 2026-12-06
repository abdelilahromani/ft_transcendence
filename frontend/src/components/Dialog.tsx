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
  event.preventDefault();
  if (!controls.length) return;
  const activeIndex = controls.findIndex((control) => control === document.activeElement);
  const next = event.shiftKey
    ? (activeIndex <= 0 ? controls.length - 1 : activeIndex - 1)
    : (activeIndex + 1) % controls.length;
  controls[next]?.focus();
}

export default function Dialog({
  titleId,
  descriptionId,
  role,
  dismissOnBackdrop,
  busy,
  onClose,
  className,
  children,
}: {
  titleId: string;
  descriptionId?: string;
  role?: "alertdialog";
  dismissOnBackdrop?: boolean;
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
      role={role}
      onMouseDown={(event) => {
        if (!dismissOnBackdrop || busy || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX >= bounds.right ||
            event.clientY < bounds.top || event.clientY >= bounds.bottom) onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={wrapTabFocus}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto bg-white shadow-xl ${className}`}
    >
      {children}
    </dialog>
  );
}
