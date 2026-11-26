export const PAGE_SIZE = 10;

/** Parses a ?page= value into a 1-based page number (bad input -> 1). */
export function parsePage(raw: unknown): number {
  const n = typeof raw === "string" ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/** Slices one page out of a list. An out-of-range page is clamped to the last page. */
export function paginate<T>(items: T[], requestedPage: number, size = PAGE_SIZE) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (page - 1) * size;
  return {
    items: items.slice(startIndex, startIndex + size),
    page,
    totalPages,
    total,
    from: total === 0 ? 0 : startIndex + 1,
    to: Math.min(startIndex + size, total),
  };
}
