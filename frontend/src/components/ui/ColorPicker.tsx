const defaultTeamColours = [
  "#2563eb",
  "#ff6836",
  "#7c3aed",
  "#0f9f6e",
  "#db2777",
  "#0891b2",
];

type ColorPickerProps = {
  name: string;
  value: string;
  onChange: (colour: string) => void;
  colours?: string[];
  disabled?: boolean;
  "aria-label"?: string;
};

export default function ColorPicker({
  name,
  value,
  onChange,
  colours = defaultTeamColours,
  disabled = false,
  "aria-label": ariaLabel = "Team colour",
}: ColorPickerProps) {
  return (
    <div
      className="flex flex-wrap gap-3"
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {colours.map((colour) => {
        const selected = value === colour;

        return (
          <label
            className={disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}
            key={colour}
          >
            <input
              className="peer sr-only"
              type="radio"
              name={name}
              value={colour}
              checked={selected}
              disabled={disabled}
              onChange={() => onChange(colour)}
              aria-label={`Use ${colour} as the team colour`}
            />

            <span
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white shadow-sm ring-1 ring-border transition-transform duration-150 peer-checked:scale-110 peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-[var(--tr-color-focus)]"
              style={{ backgroundColor: colour }}
              aria-hidden="true"
            >
              {selected && (
                <svg
                  className="h-4 w-4 text-white drop-shadow-sm"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path
                    d="m5 10 3 3 7-7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}
