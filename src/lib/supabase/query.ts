import "server-only";

type Res = { error: { message: string; code?: string } | null; data: unknown };
type Ok<R> = Extract<R, { error: null }> extends never ? R : Extract<R, { error: null }>;

/**
 * Unwrap a Supabase response, throwing on error so the route's error boundary
 * shows a real failure instead of an empty "No data" table.
 */
export function must<R extends Res>(res: R, label: string): Ok<R>["data"] {
  if (res.error) {
    console.error(`[db] ${label} failed:`, res.error.code ?? "", res.error.message);
    throw new Error(`Could not load ${label}.`);
  }
  return res.data as Ok<R>["data"];
}

const PAGE = 1000;

/**
 * PostgREST caps each response (1000 rows by default). Reads every page of a
 * query; the builder must have a stable order so pages don't overlap.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
  label: string,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const res = await page(from, from + PAGE - 1);
    const data = must(res, label) ?? [];
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}
