import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  adminUserKeys,
  invalidateAdminUserIdentityQueries,
  useAdminUser,
  useAdminUsers,
  useDeleteAdminUser,
  useUpdateAdminUser,
  useUpdateAdminUserRole,
  useVerifyAdminUser,
} from "../../hooks/useAdminUsers";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import type {
  AdminUser,
  AdminUserGlobalRole,
  UpdateAdminUserInput,
} from "../../types/adminUser";
import {
  ApiError,
  getApiErrorMessage,
  getApiFieldError,
  getApiFormError,
  shouldVerifyMutationResult,
} from "../../utils/apiClient";
import AdminPagination from "./AdminPagination";
import AdminDialog from "./AdminDialog";

type RoleFilter = AdminUserGlobalRole | "ALL";
type AccountChange =
  | { kind: "details"; data: UpdateAdminUserInput }
  | { kind: "role"; globalRole: AdminUserGlobalRole };
type UnverifiedAccountChange = AccountChange | { kind: "delete" };

const roleFilters: RoleFilter[] = [
  "ALL",
  "SUPER_ADMIN",
  "ADMIN",
  "USER",
];

const roleStyles: Record<AdminUserGlobalRole, string> = {
  SUPER_ADMIN: "border-ink-300 bg-ink-900 text-white",
  ADMIN: "border-brand-200 bg-brand-50 text-brand-700",
  USER: "border-ink-200 bg-ink-50 text-ink-600",
};

export default function AdminUsersPanel() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const [role, setRole] = useState<RoleFilter>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [unavailableAccountId, setUnavailableAccountId] = useState<AdminUser["id"] | null>(null);
  const ledgerHeading = useRef<HTMLHeadingElement>(null);
  const manageTrigger = useRef<{ userId: string; button: HTMLButtonElement } | null>(null);
  const accountDeleted = useRef(false);
  useLayoutEffect(() => {
    if (selectedUser) return;
    const trigger = manageTrigger.current?.button;
    if (unavailableAccountId || accountDeleted.current || trigger?.isConnected === false) {
      ledgerHeading.current?.focus();
    } else {
      trigger?.focus();
    }
    manageTrigger.current = null;
    accountDeleted.current = false;
  }, [selectedUser, unavailableAccountId]);
  useEffect(() => {
    if (!unavailableAccountId) return;
    queryClient.setQueryData(adminUserKeys.detail(unavailableAccountId), null);
    queryClient.setQueryData(adminUserKeys.verification(unavailableAccountId), null);
    void invalidateAdminUserIdentityQueries(queryClient);
  }, [queryClient, unavailableAccountId]);
  const usersQuery = useAdminUsers({
    globalRole: role === "ALL" ? undefined : role,
    search: search || undefined,
    page,
    limit: 10,
    sort: "createdAt",
    order: "desc",
  });
  const users = (usersQuery.data?.users ?? []).filter((user) => user.id !== unavailableAccountId);
  const accountQuery = useAdminUser(selectedUser?.id ?? "");
  if (
    selectedUser &&
    (accountQuery.data === null ||
      (accountQuery.error instanceof ApiError && accountQuery.error.status === 404))
  ) {
    setSelectedUser(null);
    setUnavailableAccountId(selectedUser.id);
  }
  const pagination = usersQuery.data?.pagination;
  const lastPage = Math.max(1, pagination?.totalPages ?? 1);
  const outOfRangeResponse = pagination && pagination.page > lastPage;
  const isLoadingList =
    usersQuery.isPending ||
    usersQuery.isPlaceholderData ||
    outOfRangeResponse;
  if (pagination && !usersQuery.isPlaceholderData && page > lastPage) {
    setPage(lastPage);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function openManage(user: AdminUser, trigger: HTMLButtonElement) {
    const accountKey = adminUserKeys.detail(user.id);
    if (!queryClient.getQueryState(accountKey)) {
      queryClient.setQueryData(accountKey, user, {
        updatedAt: usersQuery.dataUpdatedAt,
      });
    }
    manageTrigger.current = { userId: user.id, button: trigger };
    setUnavailableAccountId(null);
    setSelectedUser(user);
  }

  function closeUnavailableAccount(userId: AdminUser["id"]) {
    setSelectedUser((current) => current?.id === userId ? null : current);
    setUnavailableAccountId(userId);
  }

  return (
    <section aria-labelledby="admin-users-title" className="mt-7">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2
            ref={ledgerHeading}
            id="admin-users-title"
            tabIndex={-1}
            className="text-xl font-bold text-ink-900"
          >
            Platform user ledger
          </h2>
          <p className="mt-1 text-sm leading-6 text-ink-600">
            Search accounts, maintain profile details, and manage global roles.
            Team permissions are managed inside each team.
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-sm gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search platform users</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500"
              size={15}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              maxLength={100}
              placeholder="Search username or email"
              className="h-9 w-full rounded-md border border-ink-300 bg-white pr-3 pl-9 text-sm focus:border-brand-700 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="h-9 rounded-md border border-ink-300 bg-white px-3 text-sm font-bold text-ink-900 hover:bg-ink-50"
          >
            Search
          </button>
        </form>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Filter users by global role">
        {roleFilters.map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={role === filter}
            onClick={() => {
              setRole(filter);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/35 focus-visible:ring-offset-2 ${
              role === filter
                ? "border-ink-950 bg-ink-950 text-white shadow-sm"
                : "border-ink-200 bg-white text-ink-600 hover:border-ink-300 hover:bg-ink-50"
            }`}
          >
            {formatRole(filter)}
          </button>
        ))}
      </div>

      {unavailableAccountId && (
        <p role="status" className="mt-5 text-sm text-ink-700">
          This account is no longer available.
        </p>
      )}
      <div className="mt-5 overflow-hidden rounded-xl border border-ink-200 bg-white">
        {isLoadingList ? (
          <UserListLoading />
        ) : usersQuery.isError ? (
          <UserListError
            error={usersQuery.error}
            onRetry={() => void usersQuery.refetch()}
          />
        ) : users.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <UsersRound className="mx-auto text-ink-400" size={27} aria-hidden="true" />
            <p className="mt-3 font-bold text-ink-900">No matching users</p>
            <p className="mt-1 text-sm text-ink-600">
              Try another username, email, or role filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-ink-200">
            {users.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                isCurrentUser={user.id === currentUser?.id}
                onManage={(trigger) => openManage(user, trigger)}
              />
            ))}
          </div>
        )}
        {pagination && !isLoadingList && (
          <AdminPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            label="user"
            onPageChange={setPage}
          />
        )}
      </div>

      {selectedUser && (
        <ManageUserModal
          key={selectedUser.id}
          user={accountQuery.data ?? selectedUser}
          isCurrentUser={selectedUser.id === currentUser?.id}
          checkingAccount={accountQuery.isFetching}
          onClose={() => setSelectedUser(null)}
          onDeleted={() => {
            if (manageTrigger.current?.userId !== selectedUser.id) return;
            accountDeleted.current = true;
            setSelectedUser(null);
          }}
          onUnavailable={() => closeUnavailableAccount(selectedUser.id)}
        />
      )}
    </section>
  );
}

function UserRow({
  user,
  isCurrentUser,
  onManage,
}: {
  user: AdminUser;
  isCurrentUser: boolean;
  onManage: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <article className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
      <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-sm font-bold text-white">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          <UserRound size={19} aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-bold text-ink-900">{user.username}</h3>
          {isCurrentUser && (
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
              YOU
            </span>
          )}
        </div>
        <p className="truncate text-sm text-ink-500">{user.email}</p>
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="text-right">
          <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${roleStyles[user.globalRole]}`}>
            {user.globalRole}
          </span>
          <p className="mt-1 font-mono text-[10px] text-ink-500">
            Joined {formatDate(user.createdAt)}
          </p>
        </div>
        <button
          type="button"
          onClick={(event) => onManage(event.currentTarget)}
          className="h-9 rounded-md border border-ink-300 bg-white px-3 text-sm font-bold text-ink-900 hover:bg-ink-50"
        >
          Manage
        </button>
      </div>
    </article>
  );
}

function ManageUserModal({
  user,
  isCurrentUser,
  checkingAccount,
  onClose,
  onDeleted,
  onUnavailable,
}: {
  user: AdminUser;
  isCurrentUser: boolean;
  checkingAccount: boolean;
  onClose: () => void;
  onDeleted: () => void;
  onUnavailable: () => void;
}) {
  const queryClient = useQueryClient();
  const [previousUser, setPreviousUser] = useState(user);
  const [usernameDraft, setUsernameDraft] = useState<string>();
  const [emailDraft, setEmailDraft] = useState<string>();
  const [roleDraft, setRoleDraft] = useState<AdminUserGlobalRole>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const manageTitle = useRef<HTMLHeadingElement>(null);
  const deleteUserButton = useRef<HTMLButtonElement>(null);
  const keepAccountButton = useRef<HTMLButtonElement>(null);
  const wasConfirmingDelete = useRef(false);
  useLayoutEffect(() => {
    if (confirmDelete) keepAccountButton.current?.focus();
    else if (wasConfirmingDelete.current) deleteUserButton.current?.focus();
    wasConfirmingDelete.current = confirmDelete;
  }, [confirmDelete]);
  const [verifiedChange, setVerifiedChange] = useState<AccountChange["kind"] | null>(null);
  const updateUser = useUpdateAdminUser();
  const updateRole = useUpdateAdminUserRole();
  const deleteUser = useDeleteAdminUser();
  const verifyUser = useVerifyAdminUser();
  const verificationKey = adminUserKeys.verification(user.id);
  const { data: unverifiedChange } = useQuery<UnverifiedAccountChange | null>({
    queryKey: verificationKey,
    queryFn: skipToken,
  });
  const usernameError = getApiFieldError(updateUser.error, "username");
  const emailError = getApiFieldError(updateUser.error, "email");
  const roleError = getApiFieldError(updateRole.error, "globalRole");
  const isMutating =
    updateUser.isPending || updateRole.isPending || deleteUser.isPending;
  const saving = isMutating || verifyUser.isPending;
  const busy = saving || checkingAccount;
  const editingBlocked = saving || Boolean(unverifiedChange);
  const writesBlocked = checkingAccount || editingBlocked;
  useLayoutEffect(() => {
    if (verifyUser.isSuccess && !unverifiedChange) restoreAccountFocus(manageTitle.current);
  }, [unverifiedChange, verifyUser.isSuccess]);
  const username = usernameDraft ?? user.username;
  const email = emailDraft ?? user.email;
  const selectedRole = roleDraft ?? user.globalRole;
  const usernameChanged = username.trim() !== user.username;
  const emailChanged = email.trim() !== user.email;
  const detailsChanged = usernameChanged || emailChanged;
  const canChangeRole =
    !isCurrentUser &&
    selectedRole !== user.globalRole &&
    canSelectRole(user.globalRole, selectedRole);

  if (previousUser !== user) {
    setPreviousUser(user);
    if (usernameDraft !== undefined && (!usernameChanged || usernameDraft.trim() === previousUser.username)) {
      setUsernameDraft(undefined);
    }
    if (emailDraft !== undefined && (!emailChanged || emailDraft.trim() === previousUser.email)) {
      setEmailDraft(undefined);
    }
    if (roleDraft === user.globalRole || (roleDraft && !canSelectRole(user.globalRole, roleDraft))) {
      setRoleDraft(undefined);
    }
  }

  async function verifyAccountChange(change: UnverifiedAccountChange) {
    try {
      const latest = await verifyUser.mutateAsync(user.id);
      if (
        change.kind === "details" &&
        (change.data.username === undefined || latest.username === change.data.username) &&
        (change.data.email === undefined || latest.email === change.data.email)
      ) {
        setUsernameDraft(undefined);
        setEmailDraft(undefined);
        updateUser.reset();
        setVerifiedChange("details");
      } else if (change.kind === "role" && latest.globalRole === change.globalRole) {
        setRoleDraft(undefined);
        updateRole.reset();
        setVerifiedChange("role");
      }
      queryClient.setQueryData(verificationKey, null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) onUnavailable();
    }
  }

  async function handleAccountError(error: unknown, change: UnverifiedAccountChange) {
    if (error instanceof ApiError && error.status === 404) {
      onUnavailable();
    } else if (
      shouldVerifyMutationResult(error) ||
      (change.kind === "role" && error instanceof ApiError && error.status === 409)
    ) {
      queryClient.setQueryData(verificationKey, change);
      await verifyAccountChange(change);
    }
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writesBlocked || !detailsChanged) return;
    setVerifiedChange(null);
    const data = {
      ...(usernameChanged ? { username: username.trim() } : {}),
      ...(emailChanged ? { email: email.trim() } : {}),
    };

    try {
      await updateUser.mutateAsync({
        userId: user.id,
        data,
      });
      setUsernameDraft(undefined);
      setEmailDraft(undefined);
    } catch (error) {
      await handleAccountError(error, { kind: "details", data });
    }
  }

  async function changeRole() {
    if (writesBlocked || !canChangeRole) return;
    setVerifiedChange(null);
    try {
      await updateRole.mutateAsync({
        userId: user.id,
        data: { globalRole: selectedRole },
      });
      setRoleDraft(undefined);
    } catch (error) {
      await handleAccountError(error, { kind: "role", globalRole: selectedRole });
    }
  }

  async function confirmUserDeletion() {
    if (writesBlocked) return;
    try {
      await deleteUser.mutateAsync(user.id);
      onDeleted();
    } catch (error) {
      await handleAccountError(error, { kind: "delete" });
    }
  }

  return (
    <AdminDialog
      titleId="manage-user-title"
      descriptionId="manage-user-description"
      busy={busy}
      onClose={onClose}
      className="max-w-2xl overflow-y-auto"
    >
      <header className="flex items-start justify-between gap-4 border-b border-ink-200 px-6 py-5">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-brand-700">
            Platform account
          </p>
          <h2
            ref={manageTitle}
            id="manage-user-title"
            tabIndex={-1}
            data-dialog-initial-focus
            className="mt-1 text-xl font-bold text-ink-900"
          >
            Manage {user.username}
          </h2>
          <p
            id="manage-user-description"
            className="mt-1 break-all text-sm text-ink-500"
          >
            {user.email} · {formatRole(user.globalRole)} account
          </p>
        </div>
        <button
          type="button"
          aria-label="Close user management"
          disabled={busy}
          onClick={onClose}
          className="rounded-md p-2 text-ink-600 hover:bg-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="space-y-8 px-6 py-6">
        {unverifiedChange && (
          <div className="rounded-lg border border-ink-200 bg-ink-50 p-4">
            {verifyUser.isPending ? (
              <p role="status" className="text-sm text-ink-600">Checking account status…</p>
            ) : (
              <>
                <p role="alert" className="text-sm text-red-600">
                  {unverifiedChange.kind === "delete"
                    ? "Could not confirm the deletion. Check the account status to continue."
                    : "Could not verify whether the change was saved. Check the account status to continue."}
                </p>
                <button
                  ref={restoreAccountFocus}
                  type="button"
                  onClick={() => void verifyAccountChange(unverifiedChange)}
                  className="mt-3 h-9 rounded-md border border-ink-300 bg-white px-3 text-sm font-bold text-ink-900 hover:bg-ink-50"
                >
                  Check status
                </button>
              </>
            )}
          </div>
        )}
        <form onSubmit={saveDetails}>
          <h3 className="font-bold text-ink-900">Account details</h3>
          <p className="mt-1 text-sm text-ink-600">
            Update the username or email stored for this account.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-[13px] font-bold text-ink-900">
              Username
              <input
                value={username}
                onChange={(event) => {
                  setUsernameDraft(event.target.value);
                  updateUser.reset();
                  if (verifiedChange === "details") setVerifiedChange(null);
                }}
                minLength={3}
                maxLength={30}
                required
                disabled={editingBlocked}
                aria-invalid={Boolean(usernameError)}
                aria-describedby={
                  usernameError ? "admin-username-error" : undefined
                }
                className={`mt-1.5 h-9 w-full rounded-md border bg-white px-2.5 text-sm font-normal focus:outline-none ${
                  usernameError
                    ? "border-red-500 focus:border-red-500"
                    : "border-ink-300 focus:border-brand-700"
                }`}
              />
              {usernameError && (
                <span
                  ref={restoreAccountFocus}
                  id="admin-username-error"
                  role="alert"
                  tabIndex={-1}
                  className="mt-1 block font-normal text-red-600"
                >
                  {usernameError}
                </span>
              )}
            </label>
            <label className="text-[13px] font-bold text-ink-900">
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmailDraft(event.target.value);
                  updateUser.reset();
                  if (verifiedChange === "details") setVerifiedChange(null);
                }}
                required
                disabled={editingBlocked}
                aria-invalid={Boolean(emailError)}
                aria-describedby={
                  emailError ? "admin-email-error" : undefined
                }
                className={`mt-1.5 h-9 w-full rounded-md border bg-white px-2.5 text-sm font-normal focus:outline-none ${
                  emailError
                    ? "border-red-500 focus:border-red-500"
                    : "border-ink-300 focus:border-brand-700"
                }`}
              />
              {emailError && (
                <span
                  ref={restoreAccountFocus}
                  id="admin-email-error"
                  role="alert"
                  tabIndex={-1}
                  className="mt-1 block font-normal text-red-600"
                >
                  {emailError}
                </span>
              )}
            </label>
          </div>
          {!unverifiedChange && updateUser.isError && !usernameError && !emailError && (
            <p ref={restoreAccountFocus} role="alert" tabIndex={-1} className="mt-3 text-sm text-red-600">
              {getApiFormError(updateUser.error, "Could not update this account.")}
            </p>
          )}
          {updateUser.isSuccess && (
            <p ref={restoreAccountFocus} role="status" tabIndex={-1} className="mt-3 text-sm text-emerald-700">
              Account details updated.
            </p>
          )}
          {verifiedChange === "details" && (
            <p ref={restoreAccountFocus} role="status" tabIndex={-1} className="mt-3 text-sm text-emerald-700">
              Account details confirmed.
            </p>
          )}
          <button
            type="submit"
            disabled={!detailsChanged || writesBlocked}
            className="mt-4 h-9 rounded-md bg-ink-900 px-4 text-sm font-bold text-white hover:bg-ink-800 disabled:opacity-40"
          >
            {updateUser.isPending ? "Saving..." : "Save details"}
          </button>
        </form>

        <section className="border-t border-ink-200 pt-7" aria-labelledby="global-role-title">
          <h3 id="global-role-title" className="font-bold text-ink-900">
            Global role
          </h3>
          <p className="mt-1 text-sm leading-6 text-ink-600">
            This controls platform permissions, not roles inside individual teams.
          </p>
          <div
            role="group"
            aria-labelledby="global-role-title"
            aria-invalid={Boolean(roleError)}
            aria-describedby={roleError ? "global-role-error" : undefined}
            className="mt-4 flex flex-wrap gap-2"
          >
            {(["SUPER_ADMIN", "ADMIN", "USER"] as const).map(
              (role) => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={selectedRole === role}
                  disabled={
                    editingBlocked ||
                    isCurrentUser ||
                    !canSelectRole(user.globalRole, role)
                  }
                  onClick={() => {
                    setRoleDraft(role === user.globalRole ? undefined : role);
                    updateRole.reset();
                    if (verifiedChange === "role") setVerifiedChange(null);
                  }}
                  className={`rounded-md border px-3 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 ${
                    selectedRole === role
                      ? "border-ink-950 bg-ink-950 text-white shadow-sm"
                      : "border-ink-200 bg-white text-ink-600 hover:border-ink-300 hover:bg-ink-50"
                  }`}
                >
                  {role}
                </button>
              ),
            )}
          </div>
          {isCurrentUser && (
            <p className="mt-3 text-xs text-ink-500">
              You cannot change your own global role.
            </p>
          )}
          {!isCurrentUser &&
            user.globalRole !== "ADMIN" &&
            user.globalRole !== "SUPER_ADMIN" && (
            <p className="mt-3 text-xs text-ink-500">
              ADMIN access is granted only by approving an Admin access request.
            </p>
          )}
          {!isCurrentUser && user.globalRole === "SUPER_ADMIN" && (
            <p className="mt-3 text-xs text-ink-500">
              SUPER_ADMIN cannot be assigned here. Existing System Admins may only be demoted when another System Admin remains.
            </p>
          )}
          {!unverifiedChange && updateRole.isError && (
            <p
              ref={restoreAccountFocus}
              id="global-role-error"
              role="alert"
              tabIndex={-1}
              className="mt-3 text-sm text-red-600"
            >
              {roleError ??
                getApiFormError(
                  updateRole.error,
                  "Could not change this role.",
                ) ??
                "Could not change this role."}
            </p>
          )}
          {updateRole.isSuccess && (
            <p ref={restoreAccountFocus} role="status" tabIndex={-1} className="mt-3 text-sm text-emerald-700">
              Global role updated.
            </p>
          )}
          {verifiedChange === "role" && (
            <p ref={restoreAccountFocus} role="status" tabIndex={-1} className="mt-3 text-sm text-emerald-700">
              Global role confirmed.
            </p>
          )}
          <button
            type="button"
            disabled={!canChangeRole || writesBlocked}
            onClick={() => void changeRole()}
            className="mt-4 h-9 rounded-md bg-ink-900 px-4 text-sm font-bold text-white hover:bg-ink-800 disabled:opacity-40"
          >
            {updateRole.isPending ? "Changing role..." : "Change role"}
          </button>
        </section>

        <section className="border-t border-red-100 pt-7" aria-labelledby="delete-user-title">
          <h3 id="delete-user-title" className="font-bold text-red-700">
            Delete account
          </h3>
          <p className="mt-1 text-sm leading-6 text-ink-600">
            This permanently removes the account and its removable platform data.
            Protected Admin and team-control rules still apply.
          </p>
          {!confirmDelete ? (
            <button
              ref={deleteUserButton}
              type="button"
              disabled={isCurrentUser || writesBlocked}
              onClick={() => {
                deleteUser.reset();
                setConfirmDelete(true);
              }}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-red-200 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              <Trash2 size={15} aria-hidden="true" />
              Delete user
            </button>
          ) : (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-bold text-red-800">
                Delete {user.username} permanently?
              </p>
              <p className="mt-1 text-xs leading-5 text-red-700">
                This action cannot be undone.
              </p>
              {!unverifiedChange && deleteUser.isError && (
                <p ref={restoreAccountFocus} role="alert" tabIndex={-1} className="mt-3 text-sm text-red-700">
                  {getApiFormError(deleteUser.error, "Could not delete this user.")}
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  ref={keepAccountButton}
                  type="button"
                  disabled={writesBlocked}
                  onClick={() => setConfirmDelete(false)}
                  className="h-9 rounded-md border border-ink-300 bg-white px-3 text-sm font-bold text-ink-900 disabled:opacity-50"
                >
                  Keep account
                </button>
                <button
                  type="button"
                  disabled={writesBlocked}
                  onClick={() => void confirmUserDeletion()}
                  className="h-9 rounded-md bg-red-600 px-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deleteUser.isPending ? "Deleting..." : "Delete permanently"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AdminDialog>
  );
}

function restoreAccountFocus(element: HTMLElement | null) {
  if (!element) return;
  const { activeElement, body } = element.ownerDocument;
  if (activeElement === body || activeElement === element.closest("dialog") || activeElement?.matches(":disabled")) {
    element.focus();
  }
}

function canSelectRole(
  currentRole: AdminUserGlobalRole,
  role: AdminUserGlobalRole,
) {
  return (
    role === currentRole ||
    role === "USER" ||
    (currentRole === "SUPER_ADMIN" && role === "ADMIN")
  );
}

function UserListLoading() {
  return (
    <div className="divide-y divide-ink-200" aria-label="Loading platform users">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="flex animate-pulse items-center gap-3 p-5">
          <div className="size-11 rounded-full bg-ink-100" />
          <div className="flex-1">
            <div className="h-4 w-36 rounded bg-ink-100" />
            <div className="mt-2 h-3 w-52 max-w-full rounded bg-ink-100" />
          </div>
          <div className="h-8 w-24 rounded bg-ink-100" />
        </div>
      ))}
    </div>
  );
}

function UserListError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p role="alert" className="font-bold text-ink-900">
        Could not load platform users
      </p>
      <p className="mt-2 text-sm text-ink-600">
        {getApiErrorMessage(error, "Try loading this list again.")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-md border border-ink-300 px-3 py-2 text-sm font-bold text-ink-900 hover:bg-ink-50"
      >
        Try again
      </button>
    </div>
  );
}

function formatRole(role: RoleFilter) {
  if (role === "ALL") return "All roles";
  if (role === "SUPER_ADMIN") return "System Admin";
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
