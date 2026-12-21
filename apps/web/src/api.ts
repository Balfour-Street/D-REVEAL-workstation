export async function request<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetch("/api/" + path, {
    ...(signal ? { signal } : {}),
    ...(data === undefined
      ? {}
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) })
  });
  const payload = await r.json();
  if (!r.ok) throw Error(payload.error || "Request failed");
  return payload;
}
