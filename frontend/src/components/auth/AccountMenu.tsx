
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronsUpDown, LogOut, UserRound } from "lucide-react";
import { getCurrentUser, logoutUser } from "../../utils/authApi";

export default function AccountMenu({
  compact = false,
  onNavigate,
}: {
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { data: user } = useQuery({
    queryKey: ["auth", "currentUser"],
    queryFn: getCurrentUser,
    retry: false,
  });

  const role =
    user?.globalRole === "ADMIN"
      ? "Administrator"
      : user?.globalRole === "MODERATOR"
        ? "Moderator"
        : user?.globalRole === "GUEST"
          ? "Guest"
          : "Member";

  async function handleLogout() {
    setLoading(true);
    setError("");

    try {
      await logoutUser();
      queryClient.clear();
      navigate("/login", { replace: true });
    } catch {
      setError("Failed to sign out. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative mt-auto border-t border-gray-200 px-1.5 py-2 sm:px-2.5">
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Close account menu"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setMenuOpen(false)}
          />

          <div
            role="menu"
            aria-label="Account"
            className={`absolute bottom-full left-2 right-2 z-30 mb-1 rounded-lg border border-gray-200 bg-white p-1 shadow-xl ${compact ? "lg:bottom-2 lg:left-full lg:right-auto lg:ml-2 lg:w-44" : ""}`}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                navigate("/app/profile");
                onNavigate?.();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-[#1a1a2e] hover:bg-gray-100"
            >
              <UserRound className="size-4" aria-hidden="true" />
              Your profile
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setConfirmOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-red-600 hover:bg-red-50"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out…
            </button>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label="Account menu"
        title={compact ? "Account menu" : undefined}
        className={`flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-gray-100 ${compact ? "lg:justify-center" : ""}`}
      >
        <div className="flex size-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a1a2e] text-white">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <UserRound className="size-4" aria-hidden="true" />
          )}
        </div>

        <div className={`min-w-0 flex-1 ${compact ? "lg:hidden" : ""}`}>
          <span className="block truncate text-[13px] font-bold text-[#1a1a2e]">
            {user?.username ?? "Account"}
          </span>
          <span className="block text-[12px] text-gray-500">
            {role}
          </span>
        </div>

        <ChevronsUpDown
          className={`size-3.5 text-gray-400 ${compact ? "lg:hidden" : ""}`}
          aria-hidden="true"
        />
      </button>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h2
              id="logout-title"
              className="text-lg font-bold text-[#1a1a2e]"
            >
              Sign out of TeamRoom?
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              You will need to sign in again to access your workspace.
            </p>

            {error && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {error}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setConfirmOpen(false)}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={handleLogout}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {loading ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
