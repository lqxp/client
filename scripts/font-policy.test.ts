import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { fontFaceProblems, fontFileProblems, listFiles } from "./font-policy";

const ROOT = path.resolve(import.meta.dir, "..");

describe("font policy", () => {
  test("only SN Pro font files pass", () => {
    expect(fontFileProblems(["dist/assets/sn-pro-latin-wght-normal-BsW1ribJ.woff2", "dist/assets/index.css"])).toEqual([]);
    expect(fontFileProblems(["dist/fonts/roboto-400.woff2", "dist/assets/roboto-mono-latin-400-normal-GekRknry.woff2", "dist/x.ttf", "dist/sn-pro.otf"])).toHaveLength(4);
  });

  test("KaTeX's fonts pass, only as KaTeX's files and only in the math chunk's stylesheet (D-201a)", () => {
    expect(fontFileProblems(["dist/assets/KaTeX_Main-Regular-B22Nviop.woff2", "dist/assets/KaTeX_Size1-Regular-Dbsnue_I.ttf", "dist/assets/KaTeX_AMS-Regular-DMm9YOAa.woff"])).toEqual([]);
    expect(fontFileProblems(["dist/assets/KaTeX.woff2", "dist/assets/katex_main-regular-x.woff2", "dist/assets/KaTeX_Main-Regular-x.otf"])).toHaveLength(3);
    const face = "@font-face{font-family:KaTeX_Main;src:url(KaTeX_Main-Regular-B22Nviop.woff2)}";
    expect(fontFaceProblems(face, "assets/mathRender-Cx1.css")).toEqual([]);
    expect(fontFaceProblems(face, "assets/index-Cx1.css")).toEqual(["assets/index-Cx1.css: @font-face for KaTeX_Main outside the math chunk"]);
    expect(fontFaceProblems('@font-face{font-family:"Roboto"}', "assets/mathRender-Cx1.css")).toEqual(["assets/mathRender-Cx1.css: @font-face for Roboto"]);
  });

  test("exactly one Noto Color Emoji file passes (D-150), no second copy, no other name", () => {
    expect(fontFileProblems(["dist/assets/noto-color-emoji-BsW1ribJ.woff2"])).toEqual([]);
    expect(fontFileProblems(["dist/assets/noto-color-emoji-a1.woff2", "dist/assets/noto-color-emoji-b2.woff2"])).toHaveLength(1);
    expect(fontFileProblems(["dist/assets/noto-color-emoji-a1.ttf", "dist/assets/noto-sans-a1.woff2"])).toHaveLength(2);
  });

  test("the emoji @font-face must be limited by unicode-range", () => {
    const ok = '@font-face{font-family:"Noto Color Emoji";src:url(n.woff2) format("woff2");unicode-range:U+1F300-1FAFF,U+200D,U+FE0F}';
    expect(fontFaceProblems(ok, "a.css")).toEqual([]);
    expect(fontFaceProblems('@font-face{font-family:"Noto Color Emoji";src:url(n.woff2)}', "b.css")).toEqual(["b.css: @font-face for Noto Color Emoji without unicode-range"]);
  });

  test("only SN Pro @font-face rules pass", () => {
    expect(fontFaceProblems('@font-face{font-family:"SN Pro";src:url(a.woff2)}', "a.css")).toEqual([]);
    expect(fontFaceProblems('@font-face{font-family:"SN Pro"}@font-face{font-family:"Roboto Mono";src:url(b.woff2)}', "b.css")).toEqual(["b.css: @font-face for Roboto Mono"]);
    expect(fontFaceProblems("@font-face{font-family:JetBrains Mono}", "c.css")).toEqual(["c.css: @font-face for JetBrains Mono"]);
    expect(fontFaceProblems("@font-face{src:url(d.woff2)}", "d.css")).toEqual(["d.css: @font-face for an unnamed family"]);
  });

  test("the sources ship no other font", () => {
    const files = [...listFiles(path.join(ROOT, "src")), ...listFiles(path.join(ROOT, "public")), path.join(ROOT, "index.html")]
      .filter((f) => !f.includes(`${path.sep}qxp2${path.sep}wasm${path.sep}`));
    const styled = files.filter((f) => /\.(css|vue|html)$/.test(f));
    expect(styled.length).toBeGreaterThan(50);
    const problems = [
      ...fontFileProblems(files),
      ...styled.flatMap((f) => fontFaceProblems(fs.readFileSync(f, "utf8"), path.relative(ROOT, f))),
    ];
    expect(problems).toEqual([]);
  });

  test("no font package other than SN Pro is a dependency", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as Record<string, Record<string, string> | undefined>;
    const deps = Object.keys({ ...pkg["dependencies"], ...pkg["devDependencies"] });
    expect(deps.filter((d) => d.startsWith("@fontsource") && d !== "@fontsource-variable/sn-pro")).toEqual([]);
  });

  test("UI text names no font but SN Pro and the generic sans-serif", () => {
    const tokens = fs.readFileSync(path.join(ROOT, "src", "styles", "tokens.css"), "utf8");
    expect(tokens).toContain('--font: "SN Pro", sans-serif;');
    expect(tokens).not.toMatch(/monospace|Roboto|JetBrains|system-ui|Segoe|BlinkMacSystemFont/);
  });
});
