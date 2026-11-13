type Option = {
  label: string;
  value: string;
};

type FilterSelectProps = {
  options: Option[];
  value?: string;
  onChange?: (value: string) => void;
};

export default function FilterSelect({
  options,
  value,
  onChange,
}: FilterSelectProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      className="w-full min-w-0 cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm outline-none transition-all focus:border-[#ff6836] focus:shadow-[0_0_0_3px_rgba(255,104,54,0.15)]"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
