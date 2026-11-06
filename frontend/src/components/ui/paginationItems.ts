export type PaginationItem = number | "ellipsis";

export function getPaginationItems(page: number, totalPages: number) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const visiblePages = new Set([1, totalPages, page - 1, page, page + 1]);
  const pages = [...visiblePages]
    .filter((item) => item >= 1 && item <= totalPages)
    .sort((a, b) => a - b);

  const items: PaginationItem[] = [];

  pages.forEach((currentPage, index) => {
    const previousPage = pages[index - 1];
    if (previousPage && currentPage - previousPage > 1) items.push("ellipsis");
    items.push(currentPage);
  });

  return items;
}
