import Button from "./Button";
import { getPaginationItems } from "./paginationItems";

type PaginationProps = {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
  itemLabel?: string;
  disabled?: boolean;
};

export default function Pagination({
  page,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
  itemLabel = "items",
  disabled = false,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages = getPaginationItems(page, totalPages);
  const hasItemCount = totalItems !== undefined && pageSize !== undefined;
  const firstItem = hasItemCount ? (page - 1) * pageSize + 1 : 0;
  const lastItem = hasItemCount ? Math.min(page * pageSize, totalItems) : 0;

  return (
    <nav
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      aria-label="Pagination"
    >
      <p className="text-xs text-muted">
        {hasItemCount
          ? `Showing ${firstItem}–${lastItem} of ${totalItems} ${itemLabel}`
          : `Page ${page} of ${totalPages}`}
      </p>

      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Go to previous page"
        >
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m12 5-5 5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="hidden sm:inline">Previous</span>
        </Button>

        <div className="hidden items-center gap-1 sm:flex">
          {pages.map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="flex h-8 w-8 items-center justify-center text-sm text-muted"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`h-8 min-w-8 rounded-md px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  item === page
                    ? "bg-brand text-white"
                    : "text-muted hover:bg-surface-muted hover:text-ink"
                }`}
                disabled={disabled}
                aria-label={`Go to page ${item}`}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPageChange(item)}
              >
                {item}
              </button>
            ),
          )}
        </div>

        <span className="text-xs text-muted sm:hidden">
          {page} / {totalPages}
        </span>

        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Go to next page"
        >
          <span className="hidden sm:inline">Next</span>
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m8 5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Button>
      </div>
    </nav>
  );
}
