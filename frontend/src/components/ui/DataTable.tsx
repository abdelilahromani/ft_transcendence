import type { Key, ReactNode } from "react";
import EmptyState from "./EmptyState";

export type DataTableColumn<Row> = {
  key: string;
  header: string;
  render: (row: Row, index: number) => ReactNode;
  align?: "left" | "center" | "right";
  className?: string;
  mobileLabel?: string;
  hideOnMobile?: boolean;
  isRowHeader?: boolean;
};

type DataTableProps<Row> = {
  caption: string;
  columns: DataTableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row) => Key;
  loading?: boolean;
  loadingRows?: number;
  emptyState?: ReactNode;
  rowClassName?: (row: Row) => string;
};

const alignClasses = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export default function DataTable<Row>({
  caption,
  columns,
  rows,
  getRowKey,
  loading = false,
  loadingRows = 4,
  emptyState,
  rowClassName,
}: DataTableProps<Row>) {
  if (!loading && rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface shadow-sm">
        {emptyState ?? (
          <EmptyState
            title="No results"
            description="There is nothing to show here yet."
          />
        )}
      </div>
    );
  }

  const skeletonRows = Array.from({ length: loadingRows });

  return (
    <>
      <div
        className="hidden overflow-hidden rounded-lg border border-border bg-surface shadow-sm md:block"
        aria-busy={loading}
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-surface-muted">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={`px-4 py-3 font-mono text-[11px] font-semibold uppercase tracking-[var(--tr-tracking-label)] text-muted ${
                      alignClasses[column.align ?? "left"]
                    } ${column.className ?? ""}`}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {loading
                ? skeletonRows.map((_, rowIndex) => (
                    <tr key={rowIndex}>
                      {columns.map((column, columnIndex) => (
                        <td className="px-4 py-4" key={column.key}>
                          <span
                            className={`block h-4 animate-pulse rounded bg-surface-muted ${
                              columnIndex === 0 ? "w-36" : "w-24"
                            }`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                : rows.map((row, rowIndex) => (
                    <tr
                      key={getRowKey(row)}
                      className={`transition-colors hover:bg-surface-muted/50 ${
                        rowClassName?.(row) ?? ""
                      }`}
                    >
                      {columns.map((column) => {
                        const classes = `px-4 py-4 text-sm text-ink ${
                          alignClasses[column.align ?? "left"]
                        } ${column.className ?? ""}`;
                        const content = column.render(row, rowIndex);

                        return column.isRowHeader ? (
                          <th key={column.key} scope="row" className={classes}>
                            {content}
                          </th>
                        ) : (
                          <td key={column.key} className={classes}>
                            {content}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 md:hidden" aria-busy={loading}>
        {loading
          ? skeletonRows.map((_, index) => (
              <div
                className="space-y-3 rounded-lg border border-border bg-surface p-4 shadow-sm"
                key={index}
              >
                <span className="block h-4 w-36 animate-pulse rounded bg-surface-muted" />
                <span className="block h-4 w-24 animate-pulse rounded bg-surface-muted" />
                <span className="block h-8 w-full animate-pulse rounded bg-surface-muted" />
              </div>
            ))
          : rows.map((row, rowIndex) => (
              <dl
                key={getRowKey(row)}
                className={`divide-y divide-border rounded-lg border border-border bg-surface px-4 shadow-sm ${
                  rowClassName?.(row) ?? ""
                }`}
              >
                {columns
                  .filter((column) => !column.hideOnMobile)
                  .map((column) => (
                    <div
                      key={column.key}
                      className="grid grid-cols-[minmax(6rem,0.8fr)_minmax(0,1.2fr)] items-center gap-4 py-3"
                    >
                      <dt className="font-mono text-[10px] font-semibold uppercase tracking-[var(--tr-tracking-label)] text-muted">
                        {column.mobileLabel ?? column.header}
                      </dt>
                      <dd
                        className={`min-w-0 text-sm text-ink ${
                          alignClasses[column.align ?? "left"]
                        }`}
                      >
                        {column.render(row, rowIndex)}
                      </dd>
                    </div>
                  ))}
              </dl>
            ))}
      </div>
    </>
  );
}
