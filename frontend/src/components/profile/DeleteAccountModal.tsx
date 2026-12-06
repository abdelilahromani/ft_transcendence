import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { deleteOwnAccount } from "../../utils/authApi";
import { getApiFieldError, getApiFormError } from "../../utils/apiClient";
import AuthField from "../auth/AuthField";

type DeleteAccountModalProps = {
  onClose: () => void;
  onDeleted: () => void;
};

export default function DeleteAccountModal({
  onClose,
  onDeleted,
}: DeleteAccountModalProps) {
  const [confirmation, setConfirmation] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    dialog?.showModal();

    return () => {
      dialog?.close();
    };
  }, []);

  const mutation = useMutation({
    mutationFn: deleteOwnAccount,
    onSuccess: onDeleted,
  });

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (confirmation !== "DELETE" || mutation.isPending) {
      return;
    }

    mutation.mutate(confirmation);
  }

  const confirmationError = getApiFieldError(mutation.error, "confirmation");

  const formError = mutation.isError
    ? getApiFormError(mutation.error, "Failed to delete account")
    : undefined;
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-account-title"
      onCancel={(event) => {
        event.preventDefault();

        if (!mutation.isPending) {
          onClose();
        }
      }}
      className="m-auto w-[90%] max-w-md rounded-xl
        border border-ink-200 bg-white p-6 shadow-xl
        backdrop:bg-black/50"
    >
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-red-100 p-3">
          <TriangleAlert className="size-6 text-red-600" />
        </div>

        <h2
          id="delete-account-title"
          className="text-lg font-bold text-ink-900"
        >
          Delete your account?
        </h2>
      </div>

      <p className="mt-4 text-sm leading-6 text-ink-600">
        Deleting your account removes your profile and friendships. Both participants
        lose each direct conversation, including messages the other person wrote.
        Your team chat messages are removed. Team tasks are kept.
      </p>

      <p className="mt-3 text-sm font-medium text-red-600">
        This action cannot be undone.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <AuthField
          id="delete-confirmation"
          label="Type DELETE to confirm"
          type="text"
          value={confirmation}
          placeholder="DELETE"
          autoComplete="off"
          disabled={mutation.isPending}
          error={confirmationError}
          onChange={(event) => {
            setConfirmation(event.target.value);
            mutation.reset();
          }}
        />

        {formError && (
          <p role="alert" className="text-sm text-red-600">
            {formError}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="rounded-md border border-ink-300
              px-4 py-2 text-sm font-bold
              hover:bg-ink-50 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={confirmation !== "DELETE" || mutation.isPending}
            className="rounded-md bg-red-600 px-4 py-2
              text-sm font-bold text-white hover:bg-red-700
              disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? "Deleting..." : "Delete account"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
