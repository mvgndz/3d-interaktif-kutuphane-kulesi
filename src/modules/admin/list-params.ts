export const ADMIN_PAGE_SIZE = 25;
export type ListParams = { q?: string; filter?: string; page: number };
type Raw = Record<string, string | string[] | undefined>;

export function parseListParams(params: Raw): ListParams {
  const read = (key: string) => (typeof params[key] === "string" ? params[key].trim().slice(0, 100) || undefined : undefined);
  const page = Number(read("sayfa"));
  return { q: read("q"), filter: read("durum"), page: Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1 };
}
export function listHref(base: string, params: Partial<ListParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.filter) search.set("durum", params.filter);
  if (params.page && params.page > 1) search.set("sayfa", String(params.page));
  return search.size > 0 ? `${base}?${search}` : base;
}
