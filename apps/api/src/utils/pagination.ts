export interface Pagination {
  page: number;
  pageSize: number;
  skip: number;
}

// Reads ?page= and ?pageSize= from the query string with safe defaults and limits.
// Example: ?page=2&pageSize=50 -> { page: 2, pageSize: 50, skip: 50 }
export function parsePagination(query: Record<string, unknown>): Pagination {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize };
}
