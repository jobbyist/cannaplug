import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : [],
  );

describe("admin panels size to the space they have", () => {
  // A window-based span inside a container-based grid adds a squeezed second column on scaled laptops.
  it("no panel mixes container-based columns with window-based spans", () => {
    const mixed = files("src/components/admin").filter((f) => {
      const s = readFileSync(f, "utf8");
      return /@\dxl:grid-cols/.test(s) && /[\s"](md|lg|xl):col-span/.test(s);
    });
    expect(mixed).toEqual([]);
  });
});
