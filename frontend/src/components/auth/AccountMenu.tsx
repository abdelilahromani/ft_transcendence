
import { useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronsUpDown, LogOut, UserRound } from "lucide-react";
import Dialog from "../Dialog";
import {
  logoutUser,
  type AuthUser,
} from "../../utils/authApi";
import { useCurrentUser } from "../../hooks/useCurrentUser";

const globalRoleLabels = {
  SUPER_ADMIN: "System administrator",
  ADMIN: "Administrator",
  USER: "User",
} satisfies Record<AuthUser["globalRole"], string>;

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

  const { data: user } = useCurrentUser();

  const role = user ? globalRoleLabels[user.globalRole] : "Loading account";

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openOnLastItem = useRef(false);

  useLayoutEffect(() => {
    if (menuOpen) {
      const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
      items?.[openOnLastItem.current ? items.length - 1 : 0]?.focus();
    }
  }, [menuOpen]);

  function closeMenu() {
    triggerRef.current?.focus();
    setMenuOpen(false);
  }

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
    <div className="relative mt-auto border-t border-ink-200 px-1.5 py-2 sm:px-2.5">
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Close account menu"
            className="fixed inset-0 z-20 cursor-default"
            tabIndex={-1}
            onClick={closeMenu}
          />

          <div
            ref={menuRef}
            role="menu"
            onKeyDown={(event) => {
              if (event.key === "Escape" || event.key === "Tab") {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                }
                closeMenu();
                return;
              }
              const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
              const index = items.indexOf(document.activeElement as HTMLButtonElement);
              let next;
              switch (event.key) {
                case "ArrowDown": next = (index + 1) % items.length; break;
                case "ArrowUp": next = (index + items.length - 1) % items.length; break;
                case "Home": next = 0; break;
                case "End": next = items.length - 1; break;
                default: return;
              }
              event.preventDefault();
              items[next].focus();
            }}
            aria-label="Account"
            className={`absolute bottom-full left-2 right-2 z-30 mb-1 rounded-lg border border-ink-200 bg-white p-1 shadow-xl ${compact ? "lg:bottom-2 lg:left-full lg:right-auto lg:ml-2 lg:w-44" : ""}`}
          >
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                setMenuOpen(false);
                navigate("/app/profile");
                onNavigate?.();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink-900 hover:bg-ink-100"
            >
              <UserRound className="size-4" aria-hidden="true" />
              Your profile
            </button>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                closeMenu();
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
        ref={triggerRef}
        onClick={() => {
          openOnLastItem.current = false;
          setMenuOpen((open) => !open);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openOnLastItem.current = event.key === "ArrowUp";
            setMenuOpen(true);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title={compact ? "Account menu" : undefined}
        className={`flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-ink-100 ${compact ? "lg:justify-center" : ""}`}
      >
        <div className="flex size-[30px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-white">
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

        <div className={`min-w-0 flex-1 ${compact ? "lg:sr-only" : ""}`}>
          <span className="block truncate text-[13px] font-bold text-ink-900">
            {user?.username ?? "Account"}
          </span>
          <span className="block text-[12px] text-ink-500">
            {role}
          </span>
        </div>

        <span className="sr-only">Account menu</span>
        <ChevronsUpDown
          className={`size-3.5 text-ink-400 ${compact ? "lg:hidden" : ""}`}
          aria-hidden="true"
        />
      </button>

      {confirmOpen && (
        <Dialog
          titleId="logout-title"
          busy={loading}
          onClose={() => setConfirmOpen(false)}
          className="max-w-md rounded-xl p-6 backdrop:bg-black/50"
        >
          <h2
            id="logout-title"
            className="text-lg font-bold text-ink-900"
          >
            Sign out of TeamRoom?
          </h2>

          <p className="mt-2 text-sm text-ink-600">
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
              className="rounded-md border border-ink-300 px-4 py-2 text-sm font-medium hover:bg-ink-50 disabled:opacity-50"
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
        </Dialog>
      )}
    </div>
  );
}
