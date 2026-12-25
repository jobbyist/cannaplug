/**
 * The visitor's address, as reported by the host that received the request. Used for PayFast's source check, rate
 * limits (hashed) and the clinical audit trail, so it must be a header that the visitor cannot set.
 *
 * - Cloudflare Workers: only `cf-connecting-ip`. Cloudflare always sets it, while `x-forwarded-for` can carry a value
 *   the visitor sent.
 * - Vercel: `x-forwarded-for` / `x-real-ip`, which Vercel's edge overwrites. `cf-connecting-ip` is ignored there,
 *   because on Vercel anyone can send it.
 */
export function onCloudflare(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

export function clientIp(headers: Headers, cloudflare = onCloudflare()): string | null {
  if (cloudflare) return headers.get("cf-connecting-ip")?.trim() || null;
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    null
  );
}
