import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Search, UserRound, X } from "lucide-react";
import { usePlatformUsers } from "../../hooks/usePlatformUsers";
import {
  getApiErrorMessage,
  getApiFieldError,
} from "../../utils/apiClient";
import type { PublicUser } from "../../utils/usersApi";

type Props = {
  value: PublicUser | null;
  onChange: (user: PublicUser | null) => void;
  excludedUserIds?: readonly string[];
  disabled?: boolean;
  error?: string;
};

export default function PlatformUserSelector({
  value,
  onChange,
  excludedUserIds = [],
  disabled = false,
  error,
}: Props) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const listboxId = `${inputId}-options`;
  const errorId = `${inputId}-error`;
  const usersQuery = usePlatformUsers(debouncedSearch, isOpen);
  const searchError = isOpen
    ? getApiFieldError(usersQuery.error, "search")
    : undefined;
  const inputError = error || searchError;
  const excludedIds = useMemo(
    () => new Set(excludedUserIds),
    [excludedUserIds],
  );
  const availableUsers = (usersQuery.data ?? []).filter(
    (user) => !excludedIds.has(user.id),
  );
  const activeUser = availableUsers[activeIndex];

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function selectUser(user: PublicUser) {
    onChange(user);
    setSearch(user.username);
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function clearSelection() {
    onChange(null);
    setSearch("");
    setDebouncedSearch("");
    setIsOpen(true);
    setActiveIndex(-1);
  }

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={inputId}
        className="text-sm font-bold text-ink-900"
      >
        Select a TeamRoom user
      </label>

      <div className="relative mt-2">
        <Search
          aria-hidden="true"
          size={17}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500"
        />
        <input
          id={inputId}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-invalid={Boolean(inputError)}
          aria-describedby={inputError ? errorId : undefined}
          aria-activedescendant={
            isOpen && activeUser
              ? `${listboxId}-${activeUser.id}`
              : undefined
          }
          type="text"
          value={value ? value.username : search}
          disabled={disabled}
          maxLength={50}
          autoComplete="off"
          placeholder="Search by username"
          onFocus={() => setIsOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && isOpen) {
              event.preventDefault();
              event.stopPropagation();
              setIsOpen(false);
              setActiveIndex(-1);
              return;
            }

            if (event.key === "ArrowDown") {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((current) =>
                Math.min(current + 1, availableUsers.length - 1),
              );
              return;
            }

            if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((current) => Math.max(current - 1, 0));
              return;
            }

            if (
              event.key === "Enter" &&
              isOpen &&
              activeUser
            ) {
              event.preventDefault();
              selectUser(activeUser);
            }
          }}
          onChange={(event) => {
            onChange(null);
            setSearch(event.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-ink-900 outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-ink-50 ${
            inputError
              ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
              : "border-ink-300 focus:border-brand-700 focus:ring-brand-500/15"
          }`}
        />

        {value && !disabled && (
          <button
            type="button"
            onClick={clearSelection}
            aria-label="Clear selected user"
            className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {inputError && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-red-600">
          {inputError}
        </p>
      )}

      {isOpen && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-ink-200 bg-white p-1.5 shadow-lg"
        >
          {usersQuery.isPending ? (
            <p role="status" className="px-3 py-4 text-sm text-ink-600">
              Loading users...
            </p>
          ) : usersQuery.isError && !searchError ? (
            <div className="px-3 py-4">
              <p role="alert" className="text-sm text-red-700">
                {getApiErrorMessage(
                  usersQuery.error,
                  "Could not load platform users.",
                )}
              </p>
              <button
                type="button"
                onClick={() => void usersQuery.refetch()}
                className="mt-2 cursor-pointer text-sm font-bold text-ink-900 underline"
              >
                Try again
              </button>
            </div>
          ) : searchError ? (
            <p className="px-3 py-4 text-sm text-ink-600">
              Update the search above to continue.
            </p>
          ) : availableUsers.length === 0 ? (
            <p className="px-3 py-4 text-sm text-ink-600">
              No available users found.
            </p>
          ) : (
            availableUsers.map((user, index) => (
              <button
                key={user.id}
                id={`${listboxId}-${user.id}`}
                type="button"
                role="option"
                aria-selected={value?.id === user.id}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectUser(user)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left outline-none ${activeIndex === index ? "bg-brand-50" : "hover:bg-brand-50"}`}
              >
                <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink-900 text-white">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <UserRound aria-hidden="true" size={17} />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-ink-900">
                    {user.username}
                  </span>
                  <span className="block text-xs text-ink-500">
                    TeamRoom user
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
