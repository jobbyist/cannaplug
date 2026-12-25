/**
 * Sends one part of a file. iPhones only play video from a host that can do this, and Cloudflare's file service always
 * sends the whole file. Files there are at most 25 MB, so reading one into memory is fine.
 */
export async function partOf(response, range) {
  if (response.status !== 200) return response;
  const headers = new Headers(response.headers);
  headers.set("accept-ranges", "bytes");
  const match = /^bytes=(\d*)-(\d*)$/.exec(range?.trim() ?? "");
  if (!match || (!match[1] && !match[2])) return new Response(response.body, { headers });
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    headers.set("content-range", `bytes */${size}`);
    headers.delete("content-length");
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}

/** The files that `run_worker_first` in wrangler.jsonc hands to the Worker. */
export const isVideo = (url) => /\.(mp4|webm)$/.test(new URL(url).pathname);
