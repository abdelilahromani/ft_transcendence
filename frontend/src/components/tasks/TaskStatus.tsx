import type { TaskStatus as Status } from "../../types/task";

type Props = {
  status: Status;
  editable?: boolean;
  onChange?: (status: Status) => void;
};

const styles: Record<Status, string> = {
  TODO: "bg-gray-100 text-gray-600",
  IN_PROGRESS: "bg-sky-100 text-sky-700",
  DONE: "bg-green-100 text-green-700",
};

const labels: Record<Status, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

export default function TaskStatus({
  status,
  editable = false,
  onChange,
}: Props) {
  if (!editable) {
    return (
      <span
        className={`w-full inline-flex rounded px-2 py-1 text-xs font-semibold ${styles[status]}`}
      >
        {labels[status]}
      </span>
    );
  }

  return (
    <select
      className={`w-full cursor-pointer rounded-md border-0 px-2 py-1 text-xs font-semibold outline-none focus:ring-2 focus:ring-orange-400 ${styles[status]}`}
      onChange={(e) => onChange?.(e.target.value as Status)}
      value={status}
    >
      <option value="TODO">To do</option>
      <option value="IN_PROGRESS">In progress</option>
      <option value="DONE">Done</option>
    </select>
  );
}
