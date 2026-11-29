import { ChevronLeft, ChevronRight } from "lucide-react";

export default function AdminPagination({
  page,
  totalPages,
  total,
  label,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  label: string;
  onPageChange: (page: number) => void;
}) {
  if (total === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 border-t border-gray-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <p className="font-mono text-xs text-[#77778c]">
        {total} {total === 1 ? label : `${label}s`}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="flex size-8 items-center justify-center rounded-md border border-gray-200 bg-white text-[#55556e] hover:bg-gray-50 disabled:opacity-40"
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        <span className="min-w-20 text-center font-mono text-xs text-[#55556e]">
          {page} / {Math.max(totalPages, 1)}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="flex size-8 items-center justify-center rounded-md border border-gray-200 bg-white text-[#55556e] hover:bg-gray-50 disabled:opacity-40"
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
