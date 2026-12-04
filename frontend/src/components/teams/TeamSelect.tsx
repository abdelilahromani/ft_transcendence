import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronDown } from "lucide-react";

export type TeamSelectOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
  leading?: ReactNode;
};

type Props<T extends string> = {
  value: T | "";
  options: TeamSelectOption<T>[];
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
  variant?: "default" | "compact";
  error?: string;
  onChange: (value: T) => void;
};

export default function TeamSelect<T extends string>({
  value,
  options,
  placeholder,
  ariaLabel,
  disabled = false,
  className = "",
  variant = "default",
  error,
  onChange,
}: Props<T>) {
  const listboxId = useId();
  const errorId = `${listboxId}-error`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedOption = options.find((option) => option.value === value);
  const isCompact = variant === "compact";

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function closeOnOutsidePress(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, [isOpen]);

  function openMenu() {
    if (disabled || options.length === 0) {
      return;
    }

    const selectedIndex = options.findIndex((option) => option.value === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setIsOpen(true);
  }

  function chooseOption(option: TeamSelectOption<T>) {
    onChange(option.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || options.length === 0) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();

      if (!isOpen) {
        openMenu();
        return;
      }

      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((current) =>
        (current + direction + options.length) % options.length,
      );
      return;
    }

    if ((event.key === "Enter" || event.key === " ") && isOpen) {
      event.preventDefault();
      chooseOption(options[activeIndex]);
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={
          isOpen ? `${listboxId}-option-${activeIndex}` : undefined
        }
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`group flex w-full cursor-pointer items-center justify-between text-left outline-none transition aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus-visible:border-red-500 aria-[invalid=true]:focus-visible:ring-red-500/15 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400 disabled:shadow-none ${
          isCompact
            ? "min-h-9 gap-2 rounded-lg border border-ink-300 bg-white px-2.5 py-1.5 hover:border-ink-400 hover:bg-ink-50 focus-visible:border-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/15"
            : "min-h-12 gap-3 rounded-xl border border-ink-300 bg-ink-50 px-3.5 py-2.5 shadow-[0_1px_2px_color-mix(in_srgb,var(--color-ink-900)_4%,transparent)] hover:border-brand-300 hover:bg-white focus-visible:border-brand-700 focus-visible:ring-3 focus-visible:ring-brand-500/15"
        }`}
      >
        <span
          className={`flex min-w-0 items-center ${isCompact ? "gap-2" : "gap-3"}`}
        >
          {selectedOption?.leading}
          <span className="min-w-0">
            <span
              className={`block truncate text-sm font-bold ${
                selectedOption ? "text-ink-900" : "text-ink-500"
              }`}
            >
              {selectedOption?.label ?? placeholder}
            </span>
          </span>
        </span>

        <span
          className={`flex shrink-0 items-center justify-center text-ink-600 transition group-hover:text-brand-700 group-disabled:bg-transparent group-disabled:shadow-none group-disabled:ring-0 ${
            isCompact
              ? "size-5"
              : "size-7 rounded-lg bg-white shadow-sm ring-1 ring-ink-200"
          }`}
        >
          <ChevronDown
            aria-hidden="true"
            size={isCompact ? 14 : 16}
            className={`transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-50 mt-2 max-h-64 min-w-56 overflow-y-auto rounded-xl border border-ink-200 bg-white p-1.5 shadow-[0_18px_45px_color-mix(in_srgb,var(--color-ink-900)_16%,transparent)] ${
            isCompact ? "right-0 w-64" : "w-full"
          }`}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;

            return (
              <li
                key={option.value}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActiveIndex(index)}
                onPointerDown={(event) => {
                  event.preventDefault();
                  chooseOption(option);
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition ${
                  isActive ? "bg-brand-50" : "hover:bg-ink-50"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  {option.leading}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-ink-900">
                      {option.label}
                    </span>
                    {option.description && (
                      <span className="mt-0.5 block truncate text-xs text-ink-500">
                        {option.description}
                      </span>
                    )}
                  </span>
                </span>

                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
                    isSelected
                      ? "bg-brand-500 text-ink-900"
                      : "text-transparent"
                  }`}
                >
                  <Check aria-hidden="true" size={14} strokeWidth={2.5} />
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p id={errorId} role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
