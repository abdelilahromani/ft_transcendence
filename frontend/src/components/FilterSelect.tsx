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
      className="w-full min-w-0 cursor-pointer truncate rounded-md border border-gray-300 bg-white px-1.5 py-2.5  text-sm outline-none transition-all focus:border-[#ff6836] focus:shadow-sm"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
