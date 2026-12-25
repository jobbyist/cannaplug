import { describe, expect, it } from "vitest";
import { clientIp } from "@/lib/client-ip";

const headers = (h: Record<string, string>) => new Headers(h);

describe("clientIp", () => {
  it("on Vercel: takes the first forwarded address, then x-real-ip", () => {
    expect(clientIp(headers({ "x-forwarded-for": "197.97.145.145, 10.0.0.1" }), false)).toBe(
      "197.97.145.145",
    );
    expect(clientIp(headers({ "x-real-ip": " 41.74.179.200 " }), false)).toBe("41.74.179.200");
    expect(clientIp(headers({}), false)).toBeNull();
  });

  it("on Vercel: a cf-connecting-ip sent by the visitor is ignored", () => {
    expect(
      clientIp(
        headers({ "cf-connecting-ip": "197.97.145.145", "x-forwarded-for": "203.0.113.9" }),
        false,
      ),
    ).toBe("203.0.113.9");
  });

  it("on Cloudflare: only cf-connecting-ip counts, never a forwarded address the visitor sent", () => {
    expect(
      clientIp(
        headers({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "197.97.145.145" }),
        true,
      ),
    ).toBe("203.0.113.9");
    expect(clientIp(headers({ "x-forwarded-for": "197.97.145.145" }), true)).toBeNull();
  });
});
