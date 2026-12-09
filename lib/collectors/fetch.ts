// Polite fetching for every outside source: a clear User-Agent, a timeout,
// and a minimum gap between requests to the same host, so a run never
// hammers one site. Job boards are read through their public APIs only.

const USER_AGENT = "ScoutReach/1.0 (personal job search tool; reads public job board APIs)";
const TIMEOUT_MS = 8000;
// Minimum time between two requests to the same host.
const HOST_GAP_MS = 400;

const nextSlot = new Map<string, number>();

async function waitForHost(host: string) {
  const now = Date.now();
  const slot = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, slot + HOST_GAP_MS);
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
}

export class FetchError extends Error {}

export async function politeFetch(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  await waitForHost(new URL(url).host);
  return fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, ...init.headers },
    signal: AbortSignal.timeout(init.timeoutMs ?? TIMEOUT_MS),
  });
}

/** JSON from a public API; null on 404 (no such board), an error otherwise. */
export async function getJson<T = unknown>(url: string): Promise<T | null> {
  const res = await politeFetch(url, { headers: { Accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new FetchError(`HTTP ${res.status} from ${new URL(url).host}`);
  return (await res.json()) as T;
}

/** A page's HTML, capped in size; null when it can't be read. */
export async function getHtml(url: string, maxBytes = 600_000): Promise<string | null> {
  try {
    const res = await politeFetch(url, { headers: { Accept: "text/html" }, redirect: "follow" });
    if (!res.ok || !/html|xml/i.test(res.headers.get("content-type") ?? "")) return null;
    const text = await res.text();
    return text.slice(0, maxBytes);
  } catch {
    return null;
  }
}

/** Runs `fn` over items with at most `limit` in flight. */
export async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}
