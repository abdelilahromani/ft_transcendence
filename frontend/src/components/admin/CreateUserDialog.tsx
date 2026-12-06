import type { FormEvent } from "react";
import Dialog from "../Dialog";
import AuthField from "../auth/AuthField";
import { useCreateAdminUser } from "../../hooks/useAdminUsers";
import type { AdminUser } from "../../types/adminUser";
import { getApiFieldErrors, getApiFormError } from "../../utils/apiClient";

export default function CreateUserDialog({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: (user: AdminUser) => void;
}) {
  const create = useCreateAdminUser();
  const errors = getApiFieldErrors(create.error);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (create.isPending) return;
    const form = new FormData(event.currentTarget);
    create.mutate({
      username: String(form.get("username")).trim(),
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
    }, { onSuccess: onCreated });
  }

  return (
    <Dialog titleId="create-user-title" busy={create.isPending} onClose={onClose} className="max-w-md rounded-xl p-6">
      <h2 id="create-user-title" className="text-xl font-bold text-ink-900">Create platform user</h2>
      <p className="mt-2 text-sm text-ink-600">The new user must verify their email before signing in.</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <AuthField id="new-user-name" name="username" label="Username" autoComplete="off"
          data-dialog-initial-focus required minLength={3} maxLength={30} error={errors.username} />
        <AuthField id="new-user-email" name="email" label="Email" type="email" autoComplete="off" required error={errors.email} />
        <AuthField id="new-user-password" name="password" label="Password" type="password"
          autoComplete="new-password" minLength={8} required error={errors.password} />
        {create.isError && getApiFormError(create.error) && <p role="alert" className="text-sm text-red-700">{getApiFormError(create.error)}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={create.isPending} onClick={onClose} className="rounded-md border border-ink-300 px-3 py-2 text-sm font-bold">Cancel</button>
          <button disabled={create.isPending} className="rounded-md bg-ink-900 px-3 py-2 text-sm font-bold text-white">
            {create.isPending ? "Creating..." : "Create user"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
