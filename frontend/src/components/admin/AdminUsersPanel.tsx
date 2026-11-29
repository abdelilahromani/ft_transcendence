import { type FormEvent, useEffect, useState } from "react";
import {
  Search,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  useAdminUsers,
  useDeleteAdminUser,
  useUpdateAdminUser,
  useUpdateAdminUserRole,
} from "../../hooks/useAdminUsers";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import type {
  AdminUser,
  AdminUserGlobalRole,
} from "../../types/adminUser";
import {
  getApiErrorMessage,
  getApiFieldError,
  getApiFormError,
} from "../../utils/apiClient";
import AdminPagination from "./AdminPagination";

type RoleFilter = AdminUserGlobalRole | "ALL";

const roleFilters: RoleFilter[] = [
  "ALL",
  "SUPER_ADMIN",
  "ADMIN",
  "USER",
  "MODERATOR",
  "GUEST",
];

const roleStyles: Record<AdminUserGlobalRole, string> = {
  SUPER_ADMIN: "border-slate-300 bg-[#19192f] text-white",
  ADMIN: "border-orange-200 bg-orange-50 text-[#b94720]",
  USER: "border-gray-200 bg-gray-50 text-[#55556e]",
  MODERATOR: "border-blue-200 bg-blue-50 text-blue-700",
  GUEST: "border-purple-200 bg-purple-50 text-purple-700",
};

export default function AdminUsersPanel() {
  const { data: currentUser } = useCurrentUser();
  const [role, setRole] = useState<RoleFilter>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const usersQuery = useAdminUsers({
    globalRole: role === "ALL" ? undefined : role,
    search: search || undefined,
    page,
    limit: 10,
    sort: "createdAt",
    order: "desc",
  });
  const users = usersQuery.data?.users ?? [];
  const pagination = usersQuery.data?.pagination;

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  return (
    <section aria-labelledby="admin-users-title" className="mt-7">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="admin-users-title" className="text-xl font-bold text-[#19192f]">
            Platform user ledger
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#55556e]">
            Search accounts, maintain profile details, and manage global roles.
            Team permissions are managed inside each team.
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-sm gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search platform users</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#77778c]"
              size={15}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              maxLength={100}
              placeholder="Search username or email"
              className="h-9 w-full rounded-md border border-[#cfd3da] bg-white pr-3 pl-9 text-sm focus:border-[#c2410c] focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="h-9 rounded-md border border-[#cfd3da] bg-white px-3 text-sm font-bold text-[#19192f] hover:bg-gray-50"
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
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2410c]/35 focus-visible:ring-offset-2 ${
              role === filter
                ? "border-[#11111d] bg-[#11111d] text-white shadow-sm"
                : "border-gray-200 bg-white text-[#55556e] hover:border-gray-300 hover:bg-gray-50"
            }`}
          >
            {formatRole(filter)}
          </button>
        ))}
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white">
        {usersQuery.isPending ? (
          <UserListLoading />
        ) : usersQuery.isError ? (
          <UserListError
            error={usersQuery.error}
            onRetry={() => void usersQuery.refetch()}
          />
        ) : users.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <UsersRound className="mx-auto text-gray-400" size={27} aria-hidden="true" />
            <p className="mt-3 font-bold text-[#19192f]">No matching users</p>
            <p className="mt-1 text-sm text-[#55556e]">
              Try another username, email, or role filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {users.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                isCurrentUser={user.id === currentUser?.id}
                onManage={() => setSelectedUser(user)}
              />
            ))}
          </div>
        )}
        {pagination && (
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
          key={`${selectedUser.id}-${selectedUser.username}-${selectedUser.email}-${selectedUser.globalRole}`}
          user={selectedUser}
          isCurrentUser={selectedUser.id === currentUser?.id}
          onClose={() => setSelectedUser(null)}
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
  onManage: () => void;
}) {
  return (
    <article className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
      <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#19192f] text-sm font-bold text-white">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          <UserRound size={19} aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-bold text-[#19192f]">{user.username}</h3>
          {isCurrentUser && (
            <span className="rounded-full bg-[#fff2ed] px-2 py-0.5 text-[10px] font-bold text-[#b94720]">
              YOU
            </span>
          )}
        </div>
        <p className="truncate text-sm text-[#77778c]">{user.email}</p>
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="text-right">
          <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${roleStyles[user.globalRole]}`}>
            {user.globalRole}
          </span>
          <p className="mt-1 font-mono text-[10px] text-[#77778c]">
            Joined {formatDate(user.createdAt)}
          </p>
        </div>
        <button
          type="button"
          onClick={onManage}
          className="h-9 rounded-md border border-gray-300 bg-white px-3 text-sm font-bold text-[#19192f] hover:bg-gray-50"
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
  onClose,
}: {
  user: AdminUser;
  isCurrentUser: boolean;
  onClose: () => void;
}) {
  const [savedUser, setSavedUser] = useState(user);
  const [username, setUsername] = useState(savedUser.username);
  const [email, setEmail] = useState(savedUser.email);
  const [selectedRole, setSelectedRole] = useState(savedUser.globalRole);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const updateUser = useUpdateAdminUser();
  const updateRole = useUpdateAdminUserRole();
  const deleteUser = useDeleteAdminUser();
  const usernameError = getApiFieldError(updateUser.error, "username");
  const emailError = getApiFieldError(updateUser.error, "email");
  const roleError = getApiFieldError(updateRole.error, "globalRole");
  const isMutating =
    updateUser.isPending || updateRole.isPending || deleteUser.isPending;
  const detailsChanged =
    username.trim() !== savedUser.username || email.trim() !== savedUser.email;
  const roleChanged = selectedRole !== savedUser.globalRole;
  const promotionRequiresRequest =
    selectedRole === "ADMIN" &&
    savedUser.globalRole !== "ADMIN" &&
    savedUser.globalRole !== "SUPER_ADMIN";

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isMutating) {
        onClose();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isMutating, onClose]);

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = {
      ...(username.trim() !== savedUser.username
        ? { username: username.trim() }
        : {}),
      ...(email.trim() !== savedUser.email ? { email: email.trim() } : {}),
    };

    try {
      const updatedUser = await updateUser.mutateAsync({
        userId: savedUser.id,
        data,
      });
      setSavedUser(updatedUser);
      setUsername(updatedUser.username);
      setEmail(updatedUser.email);
    } catch {
      return;
    }
  }

  async function changeRole() {
    try {
      const updatedUser = await updateRole.mutateAsync({
        userId: savedUser.id,
        data: { globalRole: selectedRole },
      });
      setSavedUser(updatedUser);
      setSelectedRole(updatedUser.globalRole);
    } catch {
      return;
    }
  }

  async function confirmUserDeletion() {
    try {
      await deleteUser.mutateAsync(savedUser.id);
      onClose();
    } catch {
      return;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-user-title"
        aria-describedby="manage-user-description"
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-gray-200 px-6 py-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#c54c25]">
              Platform account
            </p>
            <h2 id="manage-user-title" className="mt-1 text-xl font-bold text-[#19192f]">
              Manage {savedUser.username}
            </h2>
            <p
              id="manage-user-description"
              className="mt-1 break-all text-sm text-[#77778c]"
            >
              {savedUser.email} · {formatRole(savedUser.globalRole)} account
            </p>
          </div>
          <button
            type="button"
            aria-label="Close user management"
            autoFocus
            disabled={isMutating}
            onClick={onClose}
            className="rounded-md p-2 text-[#55556e] hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-8 px-6 py-6">
          <form onSubmit={saveDetails}>
            <h3 className="font-bold text-[#19192f]">Account details</h3>
            <p className="mt-1 text-sm text-[#55556e]">
              Update the username or email stored for this account.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-[13px] font-bold text-[#19192f]">
                Username
                <input
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    updateUser.reset();
                  }}
                  minLength={3}
                  maxLength={30}
                  required
                  disabled={isMutating}
                  aria-invalid={Boolean(usernameError)}
                  aria-describedby={
                    usernameError ? "admin-username-error" : undefined
                  }
                  className={`mt-1.5 h-9 w-full rounded-md border bg-white px-2.5 text-sm font-normal focus:outline-none ${
                    usernameError
                      ? "border-red-500 focus:border-red-500"
                      : "border-[#cfd3da] focus:border-[#c2410c]"
                  }`}
                />
                {usernameError && (
                  <span
                    id="admin-username-error"
                    role="alert"
                    className="mt-1 block font-normal text-red-600"
                  >
                    {usernameError}
                  </span>
                )}
              </label>
              <label className="text-[13px] font-bold text-[#19192f]">
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    updateUser.reset();
                  }}
                  required
                  disabled={isMutating}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={
                    emailError ? "admin-email-error" : undefined
                  }
                  className={`mt-1.5 h-9 w-full rounded-md border bg-white px-2.5 text-sm font-normal focus:outline-none ${
                    emailError
                      ? "border-red-500 focus:border-red-500"
                      : "border-[#cfd3da] focus:border-[#c2410c]"
                  }`}
                />
                {emailError && (
                  <span
                    id="admin-email-error"
                    role="alert"
                    className="mt-1 block font-normal text-red-600"
                  >
                    {emailError}
                  </span>
                )}
              </label>
            </div>
            {updateUser.isError && !usernameError && !emailError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {getApiFormError(updateUser.error, "Could not update this account.")}
              </p>
            )}
            {updateUser.isSuccess && (
              <p role="status" className="mt-3 text-sm text-emerald-700">
                Account details updated.
              </p>
            )}
            <button
              type="submit"
              disabled={!detailsChanged || isMutating}
              className="mt-4 h-9 rounded-md bg-[#19192f] px-4 text-sm font-bold text-white hover:bg-[#2b2b45] disabled:opacity-40"
            >
              {updateUser.isPending ? "Saving..." : "Save details"}
            </button>
          </form>

          <section className="border-t border-gray-200 pt-7" aria-labelledby="global-role-title">
            <h3 id="global-role-title" className="font-bold text-[#19192f]">
              Global role
            </h3>
            <p className="mt-1 text-sm leading-6 text-[#55556e]">
              This controls platform permissions, not roles inside individual teams.
            </p>
            <div
              role="group"
              aria-labelledby="global-role-title"
              aria-invalid={Boolean(roleError)}
              aria-describedby={roleError ? "global-role-error" : undefined}
              className="mt-4 flex flex-wrap gap-2"
            >
              {(["SUPER_ADMIN", "ADMIN", "USER", "MODERATOR", "GUEST"] as const).map(
                (role) => (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={selectedRole === role}
                    disabled={
                      isMutating ||
                      isCurrentUser ||
                      (role === "SUPER_ADMIN" &&
                        savedUser.globalRole !== "SUPER_ADMIN") ||
                      (role === "ADMIN" &&
                        savedUser.globalRole !== "ADMIN" &&
                        savedUser.globalRole !== "SUPER_ADMIN")
                    }
                    onClick={() => {
                      setSelectedRole(role);
                      updateRole.reset();
                    }}
                    className={`rounded-md border px-3 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c2410c]/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 ${
                      selectedRole === role
                        ? "border-[#11111d] bg-[#11111d] text-white shadow-sm"
                        : "border-gray-200 bg-white text-[#55556e] hover:border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    {role}
                  </button>
                ),
              )}
            </div>
            {isCurrentUser && (
              <p className="mt-3 text-xs text-[#77778c]">
                You cannot change your own global role.
              </p>
            )}
            {!isCurrentUser &&
              savedUser.globalRole !== "ADMIN" &&
              savedUser.globalRole !== "SUPER_ADMIN" && (
              <p className="mt-3 text-xs text-[#77778c]">
                ADMIN access is granted only by approving an Admin access request.
              </p>
            )}
            {!isCurrentUser && savedUser.globalRole === "SUPER_ADMIN" && (
              <p className="mt-3 text-xs text-[#77778c]">
                SUPER_ADMIN cannot be assigned here. Existing System Admins may only be demoted when another System Admin remains.
              </p>
            )}
            {promotionRequiresRequest && (
              <p className="mt-3 text-xs text-amber-700">
                Approve this user&apos;s pending request from the Access requests tab.
              </p>
            )}
            {updateRole.isError && (
              <p
                id="global-role-error"
                role="alert"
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
              <p role="status" className="mt-3 text-sm text-emerald-700">
                Global role updated.
              </p>
            )}
            <button
              type="button"
              disabled={
                isCurrentUser ||
                !roleChanged ||
                promotionRequiresRequest ||
                isMutating
              }
              onClick={() => void changeRole()}
              className="mt-4 h-9 rounded-md bg-[#19192f] px-4 text-sm font-bold text-white hover:bg-[#2b2b45] disabled:opacity-40"
            >
              {updateRole.isPending ? "Changing role..." : "Change role"}
            </button>
          </section>

          <section className="border-t border-red-100 pt-7" aria-labelledby="delete-user-title">
            <h3 id="delete-user-title" className="font-bold text-red-700">
              Delete account
            </h3>
            <p className="mt-1 text-sm leading-6 text-[#55556e]">
              This permanently removes the account and its removable platform data.
              Protected Admin and team-control rules still apply.
            </p>
            {!confirmDelete ? (
              <button
                type="button"
                disabled={isCurrentUser || isMutating}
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
                  Delete {savedUser.username} permanently?
                </p>
                <p className="mt-1 text-xs leading-5 text-red-700">
                  This action cannot be undone.
                </p>
                {deleteUser.isError && (
                  <p role="alert" className="mt-3 text-sm text-red-700">
                    {getApiFormError(deleteUser.error, "Could not delete this user.")}
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={deleteUser.isPending}
                    onClick={() => setConfirmDelete(false)}
                    className="h-9 rounded-md border border-gray-300 bg-white px-3 text-sm font-bold text-[#19192f] disabled:opacity-50"
                  >
                    Keep account
                  </button>
                  <button
                    type="button"
                    disabled={deleteUser.isPending}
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
      </div>
    </div>
  );
}

function UserListLoading() {
  return (
    <div className="divide-y divide-gray-200" aria-label="Loading platform users">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="flex animate-pulse items-center gap-3 p-5">
          <div className="size-11 rounded-full bg-gray-100" />
          <div className="flex-1">
            <div className="h-4 w-36 rounded bg-gray-100" />
            <div className="mt-2 h-3 w-52 max-w-full rounded bg-gray-100" />
          </div>
          <div className="h-8 w-24 rounded bg-gray-100" />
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
      <p role="alert" className="font-bold text-[#19192f]">
        Could not load platform users
      </p>
      <p className="mt-2 text-sm text-[#55556e]">
        {getApiErrorMessage(error, "Try loading this list again.")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-md border border-gray-300 px-3 py-2 text-sm font-bold text-[#19192f] hover:bg-gray-50"
      >
        Try again
      </button>
    </div>
  );
}

function formatRole(role: RoleFilter) {
  if (role === "ALL") return "All roles";
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
