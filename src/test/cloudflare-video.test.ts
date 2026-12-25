import { describe, expect, it } from "vitest";

import { isVideo, partOf } from "../../cloudflare/parts.mjs";

describe("video in parts on Cloudflare", () => {
  const part = async (range: string | null) => {
    const res = await partOf(new Response("file", { headers: { "content-length": "4" } }), range);
    return [res.status, res.headers.get("content-range"), await res.text()];
  };

  it("sends the part an iPhone asks for", async () => {
    expect(await part("bytes=0-1")).toEqual([206, "bytes 0-1/4", "fi"]);
    expect(await part("bytes=2-")).toEqual([206, "bytes 2-3/4", "le"]);
    expect(await part("bytes=-1")).toEqual([206, "bytes 3-3/4", "e"]);
    expect(await part("bytes=9-")).toEqual([416, "bytes */4", ""]);
  });

  it("sends the whole file otherwise, and leaves errors alone", async () => {
    expect(await part(null)).toEqual([200, null, "file"]);
    expect(await part("bytes=0-1,2-3")).toEqual([200, null, "file"]);
    expect((await partOf(new Response("no", { status: 404 }), "bytes=0-1")).status).toBe(404);
  });

  it("is only used for video", () => {
    expect(isVideo("https://example.com/videos/a.mp4?v=1")).toBe(true);
    expect(isVideo("https://example.com/videos/mp4")).toBe(false);
  });
});
