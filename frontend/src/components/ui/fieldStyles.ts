export const fieldBaseClasses =
  "w-full rounded-md border bg-surface text-sm text-ink shadow-sm transition-colors duration-150 placeholder:text-muted/70 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted disabled:opacity-70";

export function getFieldBorderClasses(error: boolean) {
  return error
    ? "border-danger focus:border-danger"
    : "border-border-strong hover:border-muted focus:border-brand";
}
