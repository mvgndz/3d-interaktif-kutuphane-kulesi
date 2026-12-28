import { vi } from "vitest";

/** next/headers yerine geçen, tek kullanıcılı tarayıcı benzetimi. */
const jar = new Map<string, string>();
export const requestHeaders = new Headers();

export const cookieStore = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
  set: (name: string, value: string, options: { maxAge?: number } = {}) => (options.maxAge === 0 ? void jar.delete(name) : void jar.set(name, value)),
  delete: (name: string) => void jar.delete(name),
};

export function resetRequest() {
  jar.clear();
  for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key);
  requestHeaders.set("x-forwarded-for", "203.0.113.7");
  requestHeaders.set("user-agent", "vitest");
}

export const cacheMock = { updateTag: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn(), unstable_cache: <T>(query: T) => query };
