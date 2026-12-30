const jsonCache = new Map<string, Promise<unknown>>();

export function loadCachedJson<T>(url: string): Promise<T> {
  const existing = jsonCache.get(url);
  if (existing) return existing as Promise<T>;
  const req = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<T>;
    })
    .catch((err) => {
      jsonCache.delete(url);
      throw err;
    });
  jsonCache.set(url, req);
  return req;
}
