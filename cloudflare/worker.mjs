/**
 * Cannaplug's entry on Cloudflare Workers: the built server, plus video in parts, which iPhones need.
 * `bun run build:cloudflare` copies it next to the built server. Vercel never loads it.
 */
import app from "./index.mjs";
import { isVideo, partOf } from "./parts.mjs";

export default {
  ...app,
  fetch: async (request, env, ctx) =>
    isVideo(request.url)
      ? partOf(await env.ASSETS.fetch(request), request.headers.get("range"))
      : app.fetch(request, env, ctx),
};
