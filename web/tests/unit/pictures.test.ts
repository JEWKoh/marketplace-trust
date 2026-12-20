import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pictureKeys } from "../../../contracts/catalog/listing-fields";

const publicDir = path.resolve(import.meta.dirname, "..", "..", "public");
const picturesDir = path.join(publicDir, "pictures");

function filesUnder(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
}

describe("built-in SVG pictures (F-WEB-21)", () => {
  it("T-WEB-048 there are 12 SVG files, one per picture key, each under 4096 bytes and each an svg document", () => {
    expect(fs.readdirSync(picturesDir).sort()).toEqual(pictureKeys.map((key) => `${key}.svg`).sort());
    for (const key of pictureKeys) {
      const file = path.join(picturesDir, `${key}.svg`);
      expect(fs.statSync(file).size, key).toBeLessThan(4096);
      const text = fs.readFileSync(file, "utf8");
      expect(text, key).toMatch(/^<svg[\s>]/);
      expect(text, key).toContain('viewBox="0 0 320 240"');
    }
  });

  it("T-WEB-048 a picture holds no script, no external reference and no embedded raster", () => {
    for (const key of pictureKeys) {
      const text = fs.readFileSync(path.join(picturesDir, `${key}.svg`), "utf8");
      expect(text, key).not.toMatch(/<script|<foreignObject|<image|href=|xlink:|@import|url\(\s*["']?https?:|data:|on\w+=/i);
    }
  });

  it("T-WEB-050 the public folder holds only SVG pictures", () => {
    const files = filesUnder(publicDir);
    expect(files.length).toBe(12);
    for (const file of files) expect(path.extname(file), file).toBe(".svg");
  });

  it("T-WEB-050 image optimisation is off so that no raster file is ever produced", () => {
    const config = fs.readFileSync(path.resolve(publicDir, "..", "next.config.mjs"), "utf8");
    expect(config).toMatch(/images:\s*\{\s*unoptimized:\s*true\s*\}/);
  });
});
